"use client";

import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { apiGet } from "../../lib/api";

type MuseSourceId = "inbox" | "obsidian";
type MuseSourceFilter = MuseSourceId | "all";

type MuseCard = {
  id: string;
  source: MuseSourceId;
  filename: string;
  title: string;
  date: string | null;
  preview: string;
  content: string;
  meta: Record<string, string>;
  priority: string | null;
  type: string | null;
  link: string | null;
  sizeBytes: number;
  modifiedAtUtc: string;
};

type MuseSourceStatus = {
  id: MuseSourceId;
  label: string;
  path: string;
  available: boolean;
  error: string | null;
  count: number;
};

type MuseResearchPayload = {
  readOnly: true;
  fetchedAtUtc: string;
  source: MuseSourceFilter;
  sources: MuseSourceStatus[];
  cards: MuseCard[];
};

function priorityClass(p: string | null): string {
  if (!p) return "dim";
  const low = p.toLowerCase();
  if (low.includes("hoch") || low.includes("high")) return "amber";
  if (low.includes("mittel") || low.includes("med")) return "text-[var(--text)]";
  return "dim";
}

function isSafeHttpUrl(url: string | null): url is string {
  return Boolean(url && /^https?:\/\//i.test(url));
}

export default function MuseResearchWidget() {
  const [source, setSource] = useState<MuseSourceFilter>("inbox");
  const [query, setQuery] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const { data, error, isFetching, refetch } = useQuery({
    queryKey: ["qm-muse", source],
    queryFn: () => apiGet<MuseResearchPayload>(`/api/qm/muse?source=${source}`),
    refetchInterval: 60_000,
  });

  const filteredCards = useMemo(() => {
    const cards = data?.cards ?? [];
    const q = query.trim().toLowerCase();
    if (!q) return cards;
    return cards.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        c.filename.toLowerCase().includes(q) ||
        c.preview.toLowerCase().includes(q) ||
        (c.type ?? "").toLowerCase().includes(q)
    );
  }, [data?.cards, query]);

  const inboxStatus = data?.sources.find((s) => s.id === "inbox");
  const obsidianStatus = data?.sources.find((s) => s.id === "obsidian");
  const activeStatus =
    source === "inbox" ? inboxStatus : source === "obsidian" ? obsidianStatus : null;

  return (
    <div className="flex flex-col h-full text-[11px]">
      {/* Source tabs + search */}
      <div className="flex flex-wrap items-center gap-1 p-1.5 border-b border-[var(--border)] bg-[var(--panel-2)]">
        <button
          className={`term-btn text-[10px] ${source === "inbox" ? "active" : ""}`}
          onClick={() => setSource("inbox")}
        >
          INBOX {inboxStatus ? `(${inboxStatus.available ? inboxStatus.count : "!"})` : ""}
        </button>
        <button
          className={`term-btn text-[10px] ${source === "obsidian" ? "active" : ""}`}
          onClick={() => setSource("obsidian")}
          title={obsidianStatus?.available ? obsidianStatus.path : obsidianStatus?.error ?? "Obsidian QM Lernpfad"}
        >
          LERNPFAD {obsidianStatus ? `(${obsidianStatus.available ? obsidianStatus.count : "N/A"})` : ""}
        </button>
        <button
          className={`term-btn text-[10px] ${source === "all" ? "active" : ""}`}
          onClick={() => setSource("all")}
        >
          ALL
        </button>
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Filter…"
          className="ml-auto w-28 text-[10px] py-0.5 px-1.5"
        />
        <button
          className="term-btn text-[10px] py-0.5 px-1.5"
          onClick={() => refetch()}
          disabled={isFetching}
          title="Refresh (read-only)"
        >
          {isFetching ? "…" : "↻"}
        </button>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-auto p-1.5 space-y-1.5">
        {error && (
          <div className="p-2 down">Error loading Muse Research: {(error as Error).message}</div>
        )}
        {!data && !error && <div className="p-2 dim">Loading research cards…</div>}

        {activeStatus && !activeStatus.available && (
          <div className="p-2 bg-[var(--panel-2)] border border-[var(--border)] amber">
            <div>
              {activeStatus.label} not readable: {activeStatus.error ?? "unavailable"}
            </div>
            <div className="dim text-[10px] mt-0.5 break-all">{activeStatus.path}</div>
          </div>
        )}

        {data && filteredCards.length === 0 && (!activeStatus || activeStatus.available) && (
          <div className="p-2 dim">
            {query ? `No cards matching "${query}".` : "No markdown cards found."}
          </div>
        )}

        {filteredCards.map((card) => {
          const isOpen = expandedId === card.id;
          return (
            <div
              key={card.id}
              className="bg-[var(--panel-2)] border border-[var(--border)] hover:border-[var(--amber-dim)]"
            >
              <button
                type="button"
                onClick={() => setExpandedId(isOpen ? null : card.id)}
                className="w-full text-left p-2 block"
              >
                <div className="flex items-center justify-between gap-2 text-[10px] dim mb-0.5">
                  <span className="truncate">
                    {card.date ?? "—"} · {card.filename}
                  </span>
                  <span className="flex items-center gap-1.5 shrink-0">
                    {card.source === "obsidian" && <span className="text-[9px] uppercase">OBS</span>}
                    {card.type && <span className="uppercase">{card.type}</span>}
                    {card.priority && (
                      <span className={`uppercase ${priorityClass(card.priority)}`}>
                        {card.priority}
                      </span>
                    )}
                    <span className="amber">{isOpen ? "▾" : "▸"}</span>
                  </span>
                </div>
                <div className="font-bold text-[var(--text)] leading-snug">{card.title}</div>
                {!isOpen && card.preview && (
                  <div className="dim text-[10px] mt-1 line-clamp-2 leading-relaxed">
                    {card.preview}
                  </div>
                )}
              </button>

              {isOpen && (
                <div className="border-t border-[var(--border)] p-2 space-y-2 bg-black/40">
                  {isSafeHttpUrl(card.link) && (
                    <div className="text-[10px]">
                      <span className="dim">Link: </span>
                      <a
                        href={card.link}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="amber underline break-all"
                      >
                        {card.link}
                      </a>
                    </div>
                  )}

                  {Object.keys(card.meta).length > 0 && (
                    <div className="space-y-1 text-[10px] border-b border-[var(--border)] pb-1.5">
                      {Object.entries(card.meta)
                        .filter(([k]) => !["titel", "title", "link", "url", "datum_fund", "datum", "date"].includes(k))
                        .map(([k, v]) => (
                          <div key={k} className="leading-relaxed">
                            <span className="amber uppercase">{k}: </span>
                            <span className="text-[var(--text)]">{v}</span>
                          </div>
                        ))}
                    </div>
                  )}

                  <div className="whitespace-pre-wrap text-[11px] leading-relaxed text-[var(--text)] max-h-72 overflow-y-auto">
                    {card.content}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
