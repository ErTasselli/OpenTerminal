"use client";

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { apiGet, fmt, pctClass } from "../../lib/api";

type TrafficLight = "green" | "yellow" | "red";

type QmWatchdogCheck = {
  name: string;
  status: string;
  detail: string | null;
};

type QmStatusPayload = {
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
  paper: {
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
    lastFill: {
      tsUtc: string | null;
      kind: string | null;
      side: string | null;
      notionalUsd: number | null;
      costUsd: number | null;
    } | null;
    reason: string | null;
  } | null;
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

const LIGHT_META: Record<TrafficLight, { label: string; cls: string; border: string }> = {
  green: { label: "GREEN", cls: "up", border: "border-[#00c853]/50" },
  yellow: { label: "YELLOW", cls: "amber", border: "border-[#ff9900]/50" },
  red: { label: "RED", cls: "down", border: "border-[#ff3d3d]/50" },
};

function fmtUtcShort(iso: string | null): string {
  if (!iso) return "—";
  return iso.replace("T", " ").replace(/\.000Z$/, "Z");
}

function fmtUsd(n: number | null | undefined): string {
  if (n === null || n === undefined || !isFinite(n)) return "—";
  return `$${fmt(n, 2)}`;
}

function fmtSignedUsd(n: number | null | undefined): string {
  if (n === null || n === undefined || !isFinite(n)) return "—";
  return `${n >= 0 ? "+" : "-"}$${fmt(Math.abs(n), 2)}`;
}

export default function QmStatusWidget() {
  const [showLog, setShowLog] = useState(false);
  const { data, error, isFetching, refetch } = useQuery({
    queryKey: ["qm-status"],
    queryFn: () => apiGet<QmStatusPayload>("/api/qm/status"),
    refetchInterval: 15_000,
  });

  if (error) {
    return <div className="p-2 down">Error loading QM status: {(error as Error).message}</div>;
  }
  if (!data) {
    return <div className="p-2 dim">Loading QM BTC paper status…</div>;
  }

  const light = LIGHT_META[data.trafficLight];
  const p = data.paper;
  const ddPct = p?.drawdown !== null && p?.drawdown !== undefined ? p.drawdown * 100 : null;

  return (
    <div className="p-2 space-y-2 text-[11px]">
      {/* Ampel header */}
      <div className={`flex items-center justify-between gap-2 px-2 py-1.5 bg-[var(--panel-2)] border ${light.border}`}>
        <div className="flex items-center gap-2 min-w-0">
          <span className={`${light.cls} font-bold tracking-wider shrink-0`}>● {light.label}</span>
          <span className="truncate" title={data.trafficLightReason}>
            {data.trafficLightReason}
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="dim text-[10px]">BTC · READ-ONLY</span>
          <button
            className="term-btn text-[10px] py-0 px-1.5"
            onClick={() => refetch()}
            disabled={isFetching}
          >
            {isFetching ? "…" : "↻"}
          </button>
        </div>
      </div>

      {/* Paper status metrics or fallback */}
      {!data.statusFile.available || !p ? (
        <div className="px-2 py-1.5 bg-[var(--panel-2)] border border-[var(--border)] down">
          Status unavailable: {data.statusFile.error ?? "missing file"}
          <div className="dim text-[10px] mt-0.5 truncate">{data.statusFile.path}</div>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
          <div className="bg-[var(--panel-2)] border border-[var(--border)] px-2 py-1">
            <div className="dim text-[9px] uppercase">Equity / Peak</div>
            <div className="font-bold text-[12px]">{fmtUsd(p.equity)}</div>
            <div className="dim text-[10px]">Peak {fmtUsd(p.peak)}</div>
          </div>
          <div className="bg-[var(--panel-2)] border border-[var(--border)] px-2 py-1">
            <div className="dim text-[9px] uppercase">PnL / Drawdown</div>
            <div className={`font-bold text-[12px] ${pctClass(p.pnlSinceStart)}`}>
              {fmtSignedUsd(p.pnlSinceStart)}
            </div>
            <div className="dim text-[10px]">
              DD {ddPct !== null ? `${fmt(ddPct, 2)}%` : "—"}
            </div>
          </div>
          <div className="bg-[var(--panel-2)] border border-[var(--border)] px-2 py-1">
            <div className="dim text-[9px] uppercase">BTC Position</div>
            <div className="font-bold text-[12px] amber">
              {p.side ?? "—"} {p.position !== null ? fmt(p.position, 4) : ""}
            </div>
            <div className="dim text-[10px]">
              Notional {fmtUsd(p.positionNotionalUsd)} · Ref {fmtUsd(p.price)}
            </div>
          </div>
          <div className="bg-[var(--panel-2)] border border-[var(--border)] px-2 py-1">
            <div className="dim text-[9px] uppercase">Mode / Live</div>
            <div className="truncate">{p.mode ?? "—"}</div>
            <div className="text-[10px] up">live: {p.live ?? "disabled"}</div>
          </div>
          <div className="bg-[var(--panel-2)] border border-[var(--border)] px-2 py-1">
            <div className="dim text-[9px] uppercase">Last Run (UTC)</div>
            <div className="truncate">{fmtUtcShort(p.lastRunUtc)}</div>
            <div className={`text-[10px] ${data.statusFile.stale ? "amber" : "dim"}`}>
              {data.statusFile.ageMinutes !== null ? `${fmt(data.statusFile.ageMinutes, 0)}m ago` : "—"}
              {p.killSwitch ? " · KILL-SWITCH" : p.halted ? " · HALTED" : ""}
            </div>
          </div>
          <div className="bg-[var(--panel-2)] border border-[var(--border)] px-2 py-1">
            <div className="dim text-[9px] uppercase">Last Fill</div>
            {p.lastFill ? (
              <>
                <div className="truncate">
                  {p.lastFill.side} {p.lastFill.kind} {fmtUsd(p.lastFill.notionalUsd)}
                </div>
                <div className="dim text-[10px] truncate">{fmtUtcShort(p.lastFill.tsUtc)}</div>
              </>
            ) : (
              <div className="dim">None</div>
            )}
          </div>
        </div>
      )}

      {/* Watchdog checks (BTC & system only) */}
      <div className="border-t border-[var(--border)] pt-1.5">
        <div className="flex items-center justify-between mb-1">
          <span className="dim text-[10px] uppercase tracking-wider">
            Watchdog {data.watchdog.lastRunUtc ? `· ${fmtUtcShort(data.watchdog.lastRunUtc)}` : ""}
            {data.watchdog.exitCode !== null ? ` · rc=${data.watchdog.exitCode}` : ""}
          </span>
          <button
            className="term-btn text-[10px] py-0 px-1.5"
            onClick={() => setShowLog((v) => !v)}
          >
            {showLog ? "Hide log" : "Show log"}
          </button>
        </div>

        {!data.watchdog.available ? (
          <div className="amber text-[10px]">
            Watchdog log unavailable: {data.watchdog.error ?? "missing"}
          </div>
        ) : (
          <>
            {data.watchdog.checks.length > 0 && (
              <div className="flex flex-wrap gap-1 mb-1.5">
                {data.watchdog.checks.map((c) => {
                  const isOk = c.status.toLowerCase() === "ok";
                  return (
                    <span
                      key={c.name}
                      title={c.detail ?? c.status}
                      className={`px-1.5 py-0.5 text-[10px] bg-[var(--panel-2)] border border-[var(--border)] ${
                        isOk ? "up" : "amber"
                      }`}
                    >
                      {isOk ? "●" : "▲"} {c.name}
                    </span>
                  );
                })}
              </div>
            )}

            {showLog && data.watchdog.tailLines.length > 0 && (
              <pre className="bg-black/60 border border-[var(--border)] p-1.5 text-[10px] leading-tight overflow-x-auto max-h-36 overflow-y-auto dim">
                {data.watchdog.tailLines.join("\n")}
              </pre>
            )}
          </>
        )}
      </div>
    </div>
  );
}
