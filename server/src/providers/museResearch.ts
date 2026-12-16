import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";

export type MuseSourceId = "inbox" | "obsidian";
export type MuseSourceFilter = MuseSourceId | "all";

export type MuseCard = {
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

export type MuseSourceStatus = {
  id: MuseSourceId;
  label: string;
  path: string;
  available: boolean;
  error: string | null;
  count: number;
};

export type MuseResearchPayload = {
  readOnly: true;
  fetchedAtUtc: string;
  source: MuseSourceFilter;
  sources: MuseSourceStatus[];
  cards: MuseCard[];
};

export type MuseResearchOptions = {
  source?: MuseSourceFilter;
  inboxDir?: string;
  obsidianDir?: string;
  now?: Date;
};

export const DEFAULT_MUSE_INBOX_DIR = "/Users/robertmerkel/coding/trading-local/muse-inbox";
export const DEFAULT_MUSE_OBSIDIAN_DIR =
  "/Users/robertmerkel/Library/Mobile Documents/iCloud~md~obsidian/Documents/Personal/QM Lernpfad";

const MAX_FILES_PER_SOURCE = 100;
const MAX_FILE_BYTES = 256 * 1024;
const PREVIEW_LENGTH = 240;

function isFrontmatterDelimiter(line: string): boolean {
  const trimmed = line.trim();
  return trimmed === "---" || trimmed === "—" || trimmed === "--" || trimmed === "–";
}

function parseFrontmatter(raw: string): { meta: Record<string, string>; body: string } {
  const normalized = raw.replace(/\r\n/g, "\n");
  const lines = normalized.split("\n");
  if (lines.length < 3 || !isFrontmatterDelimiter(lines[0])) {
    return { meta: {}, body: normalized.trim() };
  }

  let endIdx = -1;
  for (let i = 1; i < lines.length; i++) {
    if (isFrontmatterDelimiter(lines[i])) {
      endIdx = i;
      break;
    }
  }
  if (endIdx === -1) {
    return { meta: {}, body: normalized.trim() };
  }

  const meta: Record<string, string> = {};
  let currentKey: string | null = null;
  for (let i = 1; i < endIdx; i++) {
    const line = lines[i];
    const match = line.match(/^([a-zA-Z0-9_-]+)\s*:\s*(.*)$/);
    if (match) {
      currentKey = match[1].toLowerCase();
      meta[currentKey] = match[2].trim();
    } else if (currentKey && /^\s+/.test(line)) {
      meta[currentKey] = `${meta[currentKey]} ${line.trim()}`.trim();
    }
  }

  const body = lines.slice(endIdx + 1).join("\n").trim();
  return { meta, body };
}

function extractHeadingTitle(body: string): string | null {
  for (const line of body.split("\n")) {
    const m = line.match(/^#{1,3}\s+(.+)$/);
    if (m) return m[1].trim();
  }
  return null;
}

function titleFromFilename(filename: string): string {
  const base = filename.replace(/\.md$/i, "");
  return base.replace(/^\d{4}-\d{2}-\d{2}[_-]/, "").replace(/[_-]+/g, " ").trim() || base;
}

function dateFromFilename(filename: string): string | null {
  const m = filename.match(/^(\d{4}-\d{2}-\d{2})\b/);
  return m ? m[1] : null;
}

function makePreview(meta: Record<string, string>, body: string): string {
  const preferred = meta.hypothese || meta.summary || meta.beschreibung;
  const sourceText = preferred || body;
  const cleaned = sourceText
    .split("\n")
    .map((l) => l.replace(/^#+\s*/, "").replace(/^[-*]\s+/, "").trim())
    .filter((l) => l.length > 0)
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();

  if (cleaned.length <= PREVIEW_LENGTH) return cleaned;
  return `${cleaned.slice(0, PREVIEW_LENGTH - 1).trimEnd()}…`;
}

async function readMarkdownDirectory(
  sourceId: MuseSourceId,
  label: string,
  dirPath: string
): Promise<{ status: MuseSourceStatus; cards: MuseCard[] }> {
  try {
    const entries = await readdir(dirPath, { withFileTypes: true });
    const mdFiles = entries
      .filter((e) => (e.isFile() || e.isSymbolicLink()) && !e.name.startsWith(".") && /\.md$/i.test(e.name))
      .map((e) => e.name)
      .slice(0, MAX_FILES_PER_SOURCE);

    const cards: MuseCard[] = [];

    for (const filename of mdFiles) {
      const fullPath = path.join(dirPath, filename);
      try {
        const info = await stat(fullPath);
        if (!info.isFile()) continue;
        if (info.size > MAX_FILE_BYTES) continue;

        const raw = await readFile(fullPath, "utf8");
        const { meta, body } = parseFrontmatter(raw);

        const title = meta.titel || meta.title || extractHeadingTitle(body) || titleFromFilename(filename);
        const date =
          meta.datum_fund ||
          meta.datum ||
          meta.date ||
          dateFromFilename(filename) ||
          info.mtime.toISOString().slice(0, 10);

        cards.push({
          id: `${sourceId}:${filename}`,
          source: sourceId,
          filename,
          title,
          date,
          preview: makePreview(meta, body),
          content: body || raw.trim(),
          meta,
          priority: meta.prioritaet || meta.priority || null,
          type: meta.typ || meta.type || null,
          link: meta.link || meta.url || null,
          sizeBytes: info.size,
          modifiedAtUtc: info.mtime.toISOString(),
        });
      } catch {
        // Skip unreadable individual files without crashing the directory scan.
      }
    }

    cards.sort((a, b) => {
      const dateCmp = (b.date ?? "").localeCompare(a.date ?? "");
      if (dateCmp !== 0) return dateCmp;
      const modCmp = b.modifiedAtUtc.localeCompare(a.modifiedAtUtc);
      if (modCmp !== 0) return modCmp;
      return a.filename.localeCompare(b.filename);
    });

    return {
      status: {
        id: sourceId,
        label,
        path: dirPath,
        available: true,
        error: null,
        count: cards.length,
      },
      cards,
    };
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code;
    const error =
      code === "ENOENT"
        ? "Directory not found"
        : code === "EACCES" || code === "EPERM"
          ? "Directory not readable (permission denied)"
          : err instanceof Error
            ? err.message
            : "Failed to read directory";

    return {
      status: {
        id: sourceId,
        label,
        path: dirPath,
        available: false,
        error,
        count: 0,
      },
      cards: [],
    };
  }
}

export async function getMuseResearch(options: MuseResearchOptions = {}): Promise<MuseResearchPayload> {
  const source: MuseSourceFilter = options.source ?? "inbox";
  const inboxDir = options.inboxDir ?? process.env.MUSE_INBOX_DIR ?? DEFAULT_MUSE_INBOX_DIR;
  const obsidianDir = options.obsidianDir ?? process.env.MUSE_OBSIDIAN_DIR ?? DEFAULT_MUSE_OBSIDIAN_DIR;
  const now = options.now ?? new Date();

  const [inboxRes, obsidianRes] = await Promise.all([
    readMarkdownDirectory("inbox", "Muse Inbox", inboxDir),
    readMarkdownDirectory("obsidian", "Obsidian QM Lernpfad", obsidianDir),
  ]);

  let cards: MuseCard[];
  if (source === "inbox") {
    cards = inboxRes.cards;
  } else if (source === "obsidian") {
    cards = obsidianRes.cards;
  } else {
    cards = [...inboxRes.cards, ...obsidianRes.cards].sort((a, b) => {
      const dateCmp = (b.date ?? "").localeCompare(a.date ?? "");
      if (dateCmp !== 0) return dateCmp;
      return b.modifiedAtUtc.localeCompare(a.modifiedAtUtc);
    });
  }

  return {
    readOnly: true,
    fetchedAtUtc: now.toISOString(),
    source,
    sources: [inboxRes.status, obsidianRes.status],
    cards,
  };
}
