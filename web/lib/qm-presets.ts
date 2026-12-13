import type { LayoutItem, WidgetInstance } from "../store/terminal";

export type WorkspacePresetId = "qm-morning" | "macro-world" | "research" | "markets";

export type WorkspacePreset = {
  id: WorkspacePresetId;
  label: string;
  shortLabel: string;
  description: string;
  activeSymbol?: string;
  widgets: WidgetInstance[];
  layout: LayoutItem[];
};

export const QM_MORNING_WIDGETS: WidgetInstance[] = [
  { id: "w-qm", type: "qm", linked: false },
  { id: "w-macro", type: "macro", linked: false },
  { id: "w-muse", type: "muse", linked: false },
  { id: "w-calendar", type: "calendar", linked: false },
  { id: "w-news", type: "news", linked: true },
];

export const QM_MORNING_LAYOUT: LayoutItem[] = [
  { i: "w-qm", x: 0, y: 0, w: 6, h: 11 },
  { i: "w-macro", x: 6, y: 0, w: 6, h: 11 },
  { i: "w-muse", x: 0, y: 11, w: 4, h: 17 },
  { i: "w-calendar", x: 4, y: 11, w: 4, h: 17 },
  { i: "w-news", x: 8, y: 11, w: 4, h: 17 },
];

export const WORKSPACE_PRESETS: Record<WorkspacePresetId, WorkspacePreset> = {
  "qm-morning": {
    id: "qm-morning",
    label: "QM MORNING",
    shortLabel: "MORNING",
    description: "QM Algo, Makro, Muse, Kalender & News",
    activeSymbol: "BTC-USD",
    widgets: QM_MORNING_WIDGETS,
    layout: QM_MORNING_LAYOUT,
  },
  "macro-world": {
    id: "macro-world",
    label: "MACRO & WORLD",
    shortLabel: "MACRO",
    description: "Zinskurven, Sektor-Heatmap, Kalender & Recap",
    widgets: [
      { id: "w-macro", type: "macro", linked: false },
      { id: "w-heatmap", type: "heatmap", linked: false },
      { id: "w-calendar", type: "calendar", linked: false },
      { id: "w-recap", type: "recap", linked: false },
      { id: "w-news", type: "news", linked: false },
    ],
    layout: [
      { i: "w-macro", x: 0, y: 0, w: 6, h: 13 },
      { i: "w-heatmap", x: 6, y: 0, w: 6, h: 13 },
      { i: "w-calendar", x: 0, y: 13, w: 5, h: 15 },
      { i: "w-recap", x: 5, y: 13, w: 4, h: 15 },
      { i: "w-news", x: 9, y: 13, w: 3, h: 15 },
    ],
  },
  research: {
    id: "research",
    label: "MUSE RESEARCH",
    shortLabel: "RESEARCH",
    description: "Große Muse- & Lernpfad-Ansicht plus QM & News",
    activeSymbol: "BTC-USD",
    widgets: [
      { id: "w-muse", type: "muse", linked: false },
      { id: "w-qm", type: "qm", linked: false },
      { id: "w-news", type: "news", linked: true },
    ],
    layout: [
      { i: "w-muse", x: 0, y: 0, w: 7, h: 28 },
      { i: "w-qm", x: 7, y: 0, w: 5, h: 12 },
      { i: "w-news", x: 7, y: 12, w: 5, h: 16 },
    ],
  },
  markets: {
    id: "markets",
    label: "MARKETS",
    shortLabel: "MARKETS",
    description: "Chart, Crypto-Board, Heatmap & Watchlist",
    activeSymbol: "BTC-USD",
    widgets: [
      { id: "w-chart", type: "chart", linked: true },
      { id: "w-crypto", type: "crypto", linked: false },
      { id: "w-heatmap", type: "heatmap", linked: false },
      { id: "w-watchlist", type: "watchlist", linked: false },
    ],
    layout: [
      { i: "w-chart", x: 0, y: 0, w: 7, h: 15 },
      { i: "w-crypto", x: 7, y: 0, w: 5, h: 15 },
      { i: "w-heatmap", x: 0, y: 15, w: 7, h: 13 },
      { i: "w-watchlist", x: 7, y: 15, w: 5, h: 13 },
    ],
  },
};

export const WORKSPACE_PRESET_LIST: WorkspacePreset[] = [
  WORKSPACE_PRESETS["qm-morning"],
  WORKSPACE_PRESETS["macro-world"],
  WORKSPACE_PRESETS.research,
  WORKSPACE_PRESETS.markets,
];
