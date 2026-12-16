import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { getQmStatus } from "./qmStatus.js";

const tempDirs: string[] = [];

async function makeTempDir(): Promise<string> {
  const dir = await mkdtemp(path.join(os.tmpdir(), "qm-status-test-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(async () => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    await rm(dir, { recursive: true, force: true });
  }
});

describe("getQmStatus (read-only)", () => {
  it("returns green traffic light when BTC paper and watchdog are healthy and filters out SOL checks", async () => {
    const dir = await makeTempDir();
    const statusPath = path.join(dir, "latest_status.json");
    const watchdogPath = path.join(dir, "watchdog.log");

    await writeFile(
      statusPath,
      JSON.stringify({
        generated_at_utc: "2026-12-13T19:07:09Z",
        mode: "paper_simulated",
        live: "hard_disabled",
        status: "ok",
        kill_switch: false,
        halted: false,
        venue: "hyperliquid_sim",
        last_run_utc: "2026-12-13T19:07:06Z",
        price: 47965.5,
        equity: 10070.51,
        pnl_since_start: 74.19,
        peak: 10137.27,
        drawdown: 0.006585,
        position: 0,
        position_notional_usd: 0,
        side: "FLAT",
      }),
      "utf8"
    );

    const watchdogContent = [
      "2026-12-13T19:42:28Z watchdog start",
      JSON.stringify(
        {
          ts: "2026-12-13T19:42:28Z",
          ok: true,
          checks: {
            "recorder/BTC/trades": { status: "ok", detail: "3.7 min alt" },
            "recorder/SOL/trades": { status: "fail", detail: "ignored SOL check" },
            paper: { status: "ok", detail: "last_run=2026-12-13T19:07:06Z" },
            disk: { status: "ok", detail: "12.9 GB frei" },
          },
        },
        null,
        2
      ),
      "2026-12-13T19:42:29Z watchdog done rc=0",
    ].join("\n");
    await writeFile(watchdogPath, watchdogContent, "utf8");

    const res = await getQmStatus({
      statusPath,
      watchdogLogPath: watchdogPath,
      now: new Date("2026-12-13T19:45:00Z"),
    });

    expect(res.asset).toBe("BTC");
    expect(res.readOnly).toBe(true);
    expect(res.liveTradingAllowed).toBe(false);
    expect(res.trafficLight).toBe("green");
    expect(res.statusFile.available).toBe(true);
    expect(res.paper?.equity).toBe(10070.51);
    expect(res.paper?.side).toBe("FLAT");
    expect(res.watchdog.available).toBe(true);
    expect(res.watchdog.exitCode).toBe(0);
    expect(res.watchdog.checks.map((c) => c.name)).toEqual([
      "recorder/BTC/trades",
      "paper",
      "disk",
    ]);
    expect(res.watchdog.tailLines.length).toBeLessThanOrEqual(10);
  });

  it("returns yellow when BTC paper is ok but a non-paper watchdog check fails", async () => {
    const dir = await makeTempDir();
    const statusPath = path.join(dir, "latest_status.json");
    const watchdogPath = path.join(dir, "watchdog.log");

    await writeFile(
      statusPath,
      JSON.stringify({
        status: "ok",
        mode: "paper_simulated",
        live: "hard_disabled",
        kill_switch: false,
        halted: false,
        last_run_utc: "2026-12-13T19:07:06Z",
        equity: 10070.51,
      }),
      "utf8"
    );

    await writeFile(
      watchdogPath,
      [
        "2026-12-13T19:42:28Z watchdog start",
        JSON.stringify({
          ts: "2026-12-13T19:42:28Z",
          ok: false,
          checks: {
            paper: { status: "ok", detail: "healthy" },
            news_ingest: { status: "fail", detail: "160.5 min alt" },
          },
        }),
        "2026-12-13T19:42:29Z watchdog done rc=0",
      ].join("\n"),
      "utf8"
    );

    const res = await getQmStatus({
      statusPath,
      watchdogLogPath: watchdogPath,
      now: new Date("2026-12-13T19:45:00Z"),
    });

    expect(res.trafficLight).toBe("yellow");
    expect(res.trafficLightReason).toContain("news_ingest=fail");
  });

  it("returns red when kill_switch is active or status file is missing", async () => {
    const dir = await makeTempDir();
    const missingStatus = path.join(dir, "does-not-exist.json");
    const missingWatchdog = path.join(dir, "no-watchdog.log");

    const missingRes = await getQmStatus({
      statusPath: missingStatus,
      watchdogLogPath: missingWatchdog,
    });
    expect(missingRes.trafficLight).toBe("red");
    expect(missingRes.statusFile.available).toBe(false);
    expect(missingRes.watchdog.available).toBe(false);

    const haltedPath = path.join(dir, "halted.json");
    await writeFile(
      haltedPath,
      JSON.stringify({
        status: "ok",
        kill_switch: true,
        halted: true,
        last_run_utc: "2026-12-13T19:07:06Z",
      }),
      "utf8"
    );

    const haltedRes = await getQmStatus({
      statusPath: haltedPath,
      watchdogLogPath: missingWatchdog,
      now: new Date("2026-12-13T19:10:00Z"),
    });
    expect(haltedRes.trafficLight).toBe("red");
    expect(haltedRes.trafficLightReason).toContain("Kill-switch");
  });
});
