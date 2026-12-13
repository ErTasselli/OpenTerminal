import { open, readFile, stat } from "node:fs/promises";

export type TrafficLight = "green" | "yellow" | "red";

export type QmWatchdogCheck = {
  name: string;
  status: string;
  detail: string | null;
};

export type QmLastFill = {
  tsUtc: string | null;
  kind: string | null;
  side: string | null;
  notionalUsd: number | null;
  costUsd: number | null;
};

export type QmPaperSnapshot = {
  status: string | null;
  mode: string | null;
  live: string | null;
  venue: string | null;
  killSwitch: boolean | null;
  halted: boolean | null;
  lastRunUtc: string | null;
  generatedAtUtc: string | null;
  decisionHourUtc: string | null;
  price: number | null;
  equity: number | null;
  pnlSinceStart: number | null;
  peak: number | null;
  drawdown: number | null;
  position: number | null;
  positionNotionalUsd: number | null;
  side: string | null;
  targetPosition: number | null;
  signalCore: number | null;
  lastFill: QmLastFill | null;
  reason: string | null;
};

export type QmStatusPayload = {
  asset: "BTC";
  readOnly: true;
  liveTradingAllowed: false;
  fetchedAtUtc: string;
  trafficLight: TrafficLight;
  trafficLightReason: string;
  statusFile: {
    path: string;
    available: boolean;
    error: string | null;
    stale: boolean;
    ageMinutes: number | null;
  };
  paper: QmPaperSnapshot | null;
  watchdog: {
    path: string;
    available: boolean;
    error: string | null;
    lastRunUtc: string | null;
    ok: boolean | null;
    exitCode: number | null;
    checks: QmWatchdogCheck[];
    tailLines: string[];
  };
};

export type QmStatusOptions = {
  statusPath?: string;
  watchdogLogPath?: string;
  tailLines?: number;
  staleMinutes?: number;
  now?: Date;
};

export const DEFAULT_QM_STATUS_PATH =
  "/Users/robertmerkel/coding/trading/data/paper/btc_core/latest_status.json";
export const DEFAULT_QM_WATCHDOG_LOG_PATH =
  "/Users/robertmerkel/coding/trading/logs/watchdog.log";

const MAX_WATCHDOG_TAIL_BYTES = 64 * 1024;
const DEFAULT_TAIL_LINES = 10;
const DEFAULT_STALE_MINUTES = 120;

function asString(v: unknown): string | null {
  return typeof v === "string" && v.trim().length > 0 ? v : null;
}

function asNumber(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

function asBoolean(v: unknown): boolean | null {
  return typeof v === "boolean" ? v : null;
}

function isSolCheck(name: string): boolean {
  return /(^|\/|_)sol($|\/|_)/i.test(name);
}

/** Strictly read-only tail read of at most maxBytes from the end of a file. */
async function readFileTail(filePath: string, maxBytes = MAX_WATCHDOG_TAIL_BYTES): Promise<string> {
  const info = await stat(filePath);
  const start = Math.max(0, info.size - maxBytes);
  const length = info.size - start;
  if (length <= 0) return "";

  const handle = await open(filePath, "r");
  try {
    const buf = Buffer.alloc(length);
    const { bytesRead } = await handle.read(buf, 0, length, start);
    return buf.subarray(0, bytesRead).toString("utf8");
  } finally {
    await handle.close();
  }
}

type ParsedWatchdog = {
  lastRunUtc: string | null;
  ok: boolean | null;
  exitCode: number | null;
  checks: QmWatchdogCheck[];
  tailLines: string[];
};

function parseWatchdogTail(rawTail: string, maxLines: number): ParsedWatchdog {
  const allLines = rawTail
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((l) => l.trimEnd())
    .filter((l) => l.length > 0);

  const tailLines = allLines.slice(-maxLines);

  let exitCode: number | null = null;
  let lastRunUtc: string | null = null;

  for (let i = allLines.length - 1; i >= 0; i--) {
    const m = allLines[i].match(/^(\S+)\s+watchdog\s+done\s+rc=(\d+)/);
    if (m) {
      lastRunUtc = m[1];
      exitCode = Number(m[2]);
      break;
    }
  }

  let ok: boolean | null = null;
  const checks: QmWatchdogCheck[] = [];

  // Extract the last complete JSON object block emitted by watchdog (supports both multi-line and single-line JSON).
  const lastBrace = rawTail.lastIndexOf("}");
  if (lastBrace !== -1) {
    let depth = 0;
    let inString = false;
    let startIdx = -1;
    for (let i = lastBrace; i >= 0; i--) {
      const ch = rawTail[i];
      if (ch === '"') {
        let backslashes = 0;
        for (let j = i - 1; j >= 0 && rawTail[j] === "\\"; j--) backslashes++;
        if (backslashes % 2 === 0) inString = !inString;
        continue;
      }
      if (inString) continue;
      if (ch === "}") depth++;
      else if (ch === "{") {
        depth--;
        if (depth === 0) {
          startIdx = i;
          break;
        }
      }
    }
    if (startIdx !== -1) {
      const candidate = rawTail.slice(startIdx, lastBrace + 1).trim();
      try {
        const parsed = JSON.parse(candidate) as Record<string, unknown>;
        if (typeof parsed.ok === "boolean") ok = parsed.ok;
        if (!lastRunUtc && typeof parsed.ts === "string") lastRunUtc = parsed.ts;
        if (parsed.checks && typeof parsed.checks === "object") {
          for (const [key, val] of Object.entries(parsed.checks as Record<string, unknown>)) {
            // BTC-only desk: exclude SOL-specific recorder checks.
            if (isSolCheck(key)) continue;
            const entry = val as Record<string, unknown> | null;
            checks.push({
              name: key,
              status: asString(entry?.status) ?? "unknown",
              detail: asString(entry?.detail),
            });
          }
        }
      } catch {
        // Non-JSON watchdog log format: fall back to line-based signals.
      }
    }
  }

  return { lastRunUtc, ok, exitCode, checks, tailLines };
}

function computeTrafficLight(
  statusAvailable: boolean,
  statusError: string | null,
  stale: boolean,
  ageMinutes: number | null,
  paper: QmPaperSnapshot | null,
  watchdogAvailable: boolean,
  watchdog: ParsedWatchdog | null
): { light: TrafficLight; reason: string } {
  if (!statusAvailable || !paper) {
    return {
      light: "red",
      reason: statusError ?? "BTC paper latest_status.json unavailable",
    };
  }
  if (paper.killSwitch === true) {
    return { light: "red", reason: "Kill-switch is ACTIVE" };
  }
  if (paper.halted === true) {
    return { light: "red", reason: paper.reason ? `Halted: ${paper.reason}` : "Paper runner is HALTED" };
  }
  if (paper.status && paper.status.toLowerCase() !== "ok") {
    return { light: "red", reason: `Paper status is "${paper.status}"` };
  }

  if (watchdogAvailable && watchdog) {
    if (watchdog.exitCode !== null && watchdog.exitCode !== 0) {
      return { light: "red", reason: `Watchdog exited with rc=${watchdog.exitCode}` };
    }
    const paperCheck = watchdog.checks.find((c) => c.name === "paper");
    if (paperCheck && paperCheck.status.toLowerCase() !== "ok") {
      return {
        light: "red",
        reason: `Watchdog paper check ${paperCheck.status}: ${paperCheck.detail ?? "check log"}`,
      };
    }
    if (watchdog.checks.length === 0) {
      const joined = watchdog.tailLines.join("\n");
      if (/\b(CRITICAL|FATAL|ERROR)\b/i.test(joined)) {
        return { light: "red", reason: "Watchdog log reports ERROR/CRITICAL" };
      }
    }
  }

  if (stale) {
    return {
      light: "yellow",
      reason: `Paper status stale (${ageMinutes !== null ? `${Math.round(ageMinutes)} min` : "unknown age"})`,
    };
  }
  if (!watchdogAvailable || !watchdog) {
    return { light: "yellow", reason: "BTC paper OK, watchdog.log unavailable" };
  }

  const failingChecks = watchdog.checks.filter((c) => c.status.toLowerCase() !== "ok");
  if (failingChecks.length > 0) {
    const names = failingChecks.map((c) => `${c.name}=${c.status}`).join(", ");
    return { light: "yellow", reason: `BTC paper OK; watchdog alert: ${names}` };
  }

  if (watchdog.ok === false && watchdog.checks.length === 0) {
    return { light: "yellow", reason: "BTC paper OK; watchdog reported ok=false" };
  }

  if (watchdog.checks.length === 0) {
    const joined = watchdog.tailLines.join("\n");
    if (/\b(WARN|WARNING)\b/i.test(joined)) {
      return { light: "yellow", reason: "BTC paper OK; watchdog log contains warnings" };
    }
  }

  return { light: "green", reason: "BTC paper runner & watchdog healthy" };
}

export async function getQmStatus(options: QmStatusOptions = {}): Promise<QmStatusPayload> {
  const statusPath = options.statusPath ?? process.env.QM_STATUS_PATH ?? DEFAULT_QM_STATUS_PATH;
  const watchdogLogPath =
    options.watchdogLogPath ?? process.env.QM_WATCHDOG_LOG_PATH ?? DEFAULT_QM_WATCHDOG_LOG_PATH;
  const tailLimit = Math.max(
    1,
    Math.min(50, options.tailLines ?? Number(process.env.QM_WATCHDOG_TAIL_LINES ?? DEFAULT_TAIL_LINES))
  );
  const staleMinutes = Math.max(
    1,
    options.staleMinutes ?? Number(process.env.QM_STALE_MINUTES ?? DEFAULT_STALE_MINUTES)
  );
  const now = options.now ?? new Date();

  let statusAvailable = false;
  let statusError: string | null = null;
  let paper: QmPaperSnapshot | null = null;
  let ageMinutes: number | null = null;
  let stale = false;

  try {
    const raw = await readFile(statusPath, "utf8");
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const rawFill =
      parsed.last_fill && typeof parsed.last_fill === "object"
        ? (parsed.last_fill as Record<string, unknown>)
        : null;

    paper = {
      status: asString(parsed.status),
      mode: asString(parsed.mode),
      live: asString(parsed.live),
      venue: asString(parsed.venue),
      killSwitch: asBoolean(parsed.kill_switch),
      halted: asBoolean(parsed.halted),
      lastRunUtc: asString(parsed.last_run_utc),
      generatedAtUtc: asString(parsed.generated_at_utc),
      decisionHourUtc: asString(parsed.decision_hour_utc),
      price: asNumber(parsed.price),
      equity: asNumber(parsed.equity),
      pnlSinceStart: asNumber(parsed.pnl_since_start),
      peak: asNumber(parsed.peak),
      drawdown: asNumber(parsed.drawdown),
      position: asNumber(parsed.position),
      positionNotionalUsd: asNumber(parsed.position_notional_usd),
      side: asString(parsed.side),
      targetPosition: asNumber(parsed.target_position),
      signalCore: asNumber(parsed.signal_core),
      lastFill: rawFill
        ? {
            tsUtc: asString(rawFill.ts_utc),
            kind: asString(rawFill.kind),
            side: asString(rawFill.side),
            notionalUsd: asNumber(rawFill.notional_usd),
            costUsd: asNumber(rawFill.cost_usd),
          }
        : null,
      reason: asString(parsed.reason),
    };
    statusAvailable = true;

    const tsStr = paper.lastRunUtc ?? paper.generatedAtUtc;
    if (tsStr) {
      const tsMs = Date.parse(tsStr);
      if (Number.isFinite(tsMs)) {
        ageMinutes = Math.max(0, (now.getTime() - tsMs) / 60_000);
        stale = ageMinutes > staleMinutes;
      }
    }
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code;
    statusError =
      code === "ENOENT"
        ? "Status file not found"
        : code === "EACCES"
          ? "Status file permission denied"
          : err instanceof Error
            ? `Failed to read status: ${err.message}`
            : "Failed to read status";
  }

  let watchdogAvailable = false;
  let watchdogError: string | null = null;
  let parsedWatchdog: ParsedWatchdog | null = null;

  try {
    const rawTail = await readFileTail(watchdogLogPath);
    parsedWatchdog = parseWatchdogTail(rawTail, tailLimit);
    watchdogAvailable = true;
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code;
    watchdogError =
      code === "ENOENT"
        ? "Watchdog log not found"
        : code === "EACCES"
          ? "Watchdog log permission denied"
          : err instanceof Error
            ? `Failed to read watchdog log: ${err.message}`
            : "Failed to read watchdog log";
  }

  const { light, reason } = computeTrafficLight(
    statusAvailable,
    statusError,
    stale,
    ageMinutes,
    paper,
    watchdogAvailable,
    parsedWatchdog
  );

  return {
    asset: "BTC",
    readOnly: true,
    liveTradingAllowed: false,
    fetchedAtUtc: now.toISOString(),
    trafficLight: light,
    trafficLightReason: reason,
    statusFile: {
      path: statusPath,
      available: statusAvailable,
      error: statusError,
      stale,
      ageMinutes: ageMinutes !== null ? Math.round(ageMinutes * 10) / 10 : null,
    },
    paper,
    watchdog: {
      path: watchdogLogPath,
      available: watchdogAvailable,
      error: watchdogError,
      lastRunUtc: parsedWatchdog?.lastRunUtc ?? null,
      ok: parsedWatchdog?.ok ?? null,
      exitCode: parsedWatchdog?.exitCode ?? null,
      checks: parsedWatchdog?.checks ?? [],
      tailLines: parsedWatchdog?.tailLines ?? [],
    },
  };
}
