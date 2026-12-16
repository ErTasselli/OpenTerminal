"use client";

import { useState } from "react";
import { WORKSPACE_PRESET_LIST } from "../lib/qm-presets";
import { useTerminal, type WidgetType } from "../store/terminal";

const CORE_PANELS: Array<{ type: WidgetType; label: string }> = [
  { type: "qm", label: "QM ALGO" },
  { type: "muse", label: "MUSE RESEARCH" },
  { type: "macro", label: "MACRO" },
  { type: "calendar", label: "CALENDAR" },
  { type: "news", label: "NEWS" },
  { type: "crypto", label: "CRYPTO" },
  { type: "heatmap", label: "HEATMAP" },
  { type: "recap", label: "MARKET RECAP" },
];

const EXTRA_PANELS: Array<{ type: WidgetType; label: string; key?: string }> = [
  { type: "chart", label: "CHART", key: "⌥1" },
  { type: "quote", label: "QUOTE", key: "⌥2" },
  { type: "watchlist", label: "WATCHLIST" },
  { type: "screener", label: "SCREENER", key: "⌥4" },
  { type: "options", label: "OPTIONS", key: "⌥7" },
  { type: "portfolio", label: "PORTFOLIO", key: "⌥8" },
  { type: "insider", label: "INSIDER" },
  { type: "tv", label: "LIVE TV" },
  { type: "ai", label: "AI ASSIST", key: "⌥9" },
];

export default function Sidebar() {
  const sidebarOpen = useTerminal((s) => s.sidebarOpen);
  const setSidebarOpen = useTerminal((s) => s.setSidebarOpen);
  const activePreset = useTerminal((s) => s.activePreset);
  const widgets = useTerminal((s) => s.widgets);
  const toggleWidget = useTerminal((s) => s.toggleWidget);
  const addWidget = useTerminal((s) => s.addWidget);
  const applyPreset = useTerminal((s) => s.applyPreset);
  const resetWorkspace = useTerminal((s) => s.resetWorkspace);
  const [showMore, setShowMore] = useState(false);

  if (!sidebarOpen) return null;

  const activeCounts = new Map<WidgetType, number>();
  for (const w of widgets) {
    activeCounts.set(w.type, (activeCounts.get(w.type) ?? 0) + 1);
  }

  const renderPanelRow = (item: { type: WidgetType; label: string; key?: string }) => {
    const count = activeCounts.get(item.type) ?? 0;
    const isOn = count > 0;
    return (
      <div
        key={item.type}
        className="flex items-center justify-between hover:bg-[#1a1a1a] group"
      >
        <button
          type="button"
          onClick={() => toggleWidget(item.type)}
          title={isOn ? `${item.label} ausblenden` : `${item.label} einblenden`}
          className="flex-1 text-left px-2.5 py-1.5 text-[11px] flex items-center gap-1.5 min-w-0"
        >
          <span className={`text-[9px] ${isOn ? "up" : "dim"}`}>{isOn ? "●" : "○"}</span>
          <span className={`truncate ${isOn ? "text-[var(--text)]" : "dim group-hover:text-[var(--text)]"}`}>
            {item.label}
          </span>
          {count > 1 && <span className="dim text-[9px]">×{count}</span>}
        </button>
        <button
          type="button"
          onClick={() => addWidget(item.type)}
          title={`Weiteres ${item.label}-Panel hinzufügen`}
          className="px-2 py-1 text-[10px] dim hover:text-[var(--amber)] opacity-40 group-hover:opacity-100"
        >
          {item.key ? item.key : "+"}
        </button>
      </div>
    );
  };

  return (
    <nav className="w-44 bg-[var(--panel)] border-r border-[var(--border)] flex flex-col shrink-0 overflow-hidden">
      <div className="flex items-center justify-between px-2.5 py-1.5 border-b border-[var(--border)] bg-[var(--panel-2)]">
        <span className="amber text-[10px] font-bold uppercase tracking-wider">Desk Menu</span>
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          title="Menü einklappen"
          className="dim hover:text-[var(--text)] text-[11px] px-1"
        >
          ✕
        </button>
      </div>

      <div className="flex-1 overflow-y-auto">
        <div className="dim px-2.5 py-1 text-[10px] uppercase tracking-wider border-b border-[var(--border)]">
          Views
        </div>
        {WORKSPACE_PRESET_LIST.map((preset) => {
          const isActive = activePreset === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => applyPreset(preset.id)}
              title={preset.description}
              className={`w-full text-left px-2.5 py-1.5 text-[11px] hover:bg-[#1a1a1a] flex items-center justify-between border-l-2 ${
                isActive
                  ? "border-[var(--amber)] amber bg-[#15120a]"
                  : "border-transparent text-[var(--text)]"
              }`}
            >
              <span>{preset.label}</span>
              {isActive && <span className="text-[9px]">●</span>}
            </button>
          );
        })}

        <div className="dim px-2.5 py-1 mt-1 text-[10px] uppercase tracking-wider border-y border-[var(--border)] flex items-center justify-between">
          <span>Panels</span>
          <span className="text-[9px]">an / aus</span>
        </div>
        {CORE_PANELS.map(renderPanelRow)}

        <button
          type="button"
          onClick={() => setShowMore((v) => !v)}
          className="w-full text-left px-2.5 py-1.5 text-[10px] uppercase tracking-wider dim hover:text-[var(--amber)] border-y border-[var(--border)] flex items-center justify-between"
        >
          <span>More Tools</span>
          <span>{showMore ? "▾" : "▸"}</span>
        </button>
        {showMore && EXTRA_PANELS.map(renderPanelRow)}
      </div>

      <div className="border-t border-[var(--border)] bg-[var(--panel-2)]">
        <button
          type="button"
          onClick={resetWorkspace}
          className="w-full text-left px-2.5 py-1.5 text-[11px] dim hover:text-[var(--down)]"
        >
          RESET VIEW
        </button>
      </div>
    </nav>
  );
}
