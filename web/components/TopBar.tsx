"use client";

import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { apiGet } from "../lib/api";
import { WORKSPACE_PRESET_LIST } from "../lib/qm-presets";
import { useTerminal } from "../store/terminal";

type Status = {
  ok: boolean;
  providers: Array<{ name: string; ok: number; failed: number; lastLatencyMs: number | null }>;
  ai: boolean;
};

function Clock({ tz, label }: { tz: string; label: string }) {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);
  if (!now) return null;
  return (
    <span className="dim">
      {label}{" "}
      <span className="text-[var(--text)]">
        {now.toLocaleTimeString("en-GB", { timeZone: tz, hour12: false })}
      </span>
    </span>
  );
}

function marketStateNY(): { label: string; open: boolean } {
  const ny = new Date(new Date().toLocaleString("en-US", { timeZone: "America/New_York" }));
  const day = ny.getDay();
  const mins = ny.getHours() * 60 + ny.getMinutes();
  const open = day >= 1 && day <= 5 && mins >= 570 && mins < 960; // 09:30–16:00
  return { label: open ? "NYSE OPEN" : "NYSE CLOSED", open };
}

export default function TopBar() {
  const setCommandOpen = useTerminal((s) => s.setCommandOpen);
  const activeSymbol = useTerminal((s) => s.activeSymbol);
  const activePreset = useTerminal((s) => s.activePreset);
  const applyPreset = useTerminal((s) => s.applyPreset);
  const sidebarOpen = useTerminal((s) => s.sidebarOpen);
  const toggleSidebar = useTerminal((s) => s.toggleSidebar);
  const { data: status } = useQuery({
    queryKey: ["status"],
    queryFn: () => apiGet<Status>("/api/status"),
    refetchInterval: 30_000,
  });

  const market = marketStateNY();
  const healthy = status?.providers.filter((p) => p.ok > 0) ?? [];

  return (
    <header className="flex items-center gap-3 px-2.5 h-8 bg-[var(--panel-2)] border-b border-[var(--border)] text-[11px] shrink-0">
      <button
        type="button"
        onClick={toggleSidebar}
        title={sidebarOpen ? "Desk-Menü einklappen" : "Desk-Menü & Panels öffnen"}
        className={`term-btn py-0 px-1.5 text-[11px] ${sidebarOpen ? "active" : ""}`}
      >
        ☰
      </button>
      <span className="amber font-bold tracking-widest shrink-0">QM TERMINAL</span>

      <div className="flex items-center gap-1 border-x border-[var(--border)] px-2">
        {WORKSPACE_PRESET_LIST.map((preset) => (
          <button
            key={preset.id}
            type="button"
            onClick={() => applyPreset(preset.id)}
            title={preset.description}
            className={`px-1.5 py-0.5 text-[10px] tracking-wider uppercase cursor-pointer ${
              activePreset === preset.id
                ? "amber font-bold border-b border-[var(--amber)]"
                : "dim hover:text-[var(--text)]"
            }`}
          >
            {preset.shortLabel}
          </button>
        ))}
      </div>

      <span className={`${market.open ? "up" : "down"} shrink-0`}>● {market.label}</span>
      <Clock tz="Europe/Berlin" label="BER" />
      <Clock tz="America/New_York" label="NY" />
      <Clock tz="Europe/London" label="LDN" />

      <button
        type="button"
        className="term-btn flex-1 max-w-sm text-left dim truncate"
        onClick={() => setCommandOpen(true)}
      >
        {activeSymbol} — search symbol… <span className="float-right">⌘K</span>
      </button>

      <span className="dim ml-auto truncate hidden xl:inline">
        feeds:{" "}
        {healthy.length > 0
          ? healthy
              .slice(0, 4)
              .map((p) => `${p.name} ${p.lastLatencyMs ?? "—"}ms`)
              .join(" · ")
          : "connecting…"}
      </span>
      <button
        type="button"
        onClick={toggleSidebar}
        className={`term-btn py-0 px-2 text-[10px] shrink-0 ${sidebarOpen ? "active" : ""}`}
      >
        {sidebarOpen ? "PANELS ✕" : "+ PANELS"}
      </button>
    </header>
  );
}
