import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { getMuseResearch } from "./museResearch.js";

const tempDirs: string[] = [];

async function makeTempDir(): Promise<string> {
  const dir = await mkdtemp(path.join(os.tmpdir(), "muse-research-test-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(async () => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    await rm(dir, { recursive: true, force: true });
  }
});

describe("getMuseResearch (read-only)", () => {
  it("parses em-dash frontmatter cards from muse-inbox and standard markdown from obsidian", async () => {
    const inboxDir = await makeTempDir();
    const obsidianDir = await makeTempDir();

    await writeFile(
      path.join(inboxDir, "2026-12-10_purgedcv.md"),
      [
        "—",
        "typ: repo",
        "titel: purgedcv — Purged/Combinatorial Cross-Validation",
        "link: https://github.com/eslazarev/purged-cross-validation",
        "datum_fund: 2026-12-10",
        "hypothese: Ersetzt handgerollte DSR/PBO-Logik durch MIT-Bibliothek.",
        "prioritaet: hoch",
        "—",
        "Detailbeschreibung der Bibliothek und ihrer Benchmarks.",
      ].join("\n"),
      "utf8"
    );

    await writeFile(
      path.join(obsidianDir, "00 Übersicht.md"),
      "# Dein Weg zum Profi-Niveau\n\nStand 9. Dez 2026. 6 Stufen, 0 bis 5.",
      "utf8"
    );

    const inboxOnly = await getMuseResearch({
      source: "inbox",
      inboxDir,
      obsidianDir,
    });
    expect(inboxOnly.readOnly).toBe(true);
    expect(inboxOnly.cards).toHaveLength(1);
    expect(inboxOnly.cards[0].title).toBe("purgedcv — Purged/Combinatorial Cross-Validation");
    expect(inboxOnly.cards[0].date).toBe("2026-12-10");
    expect(inboxOnly.cards[0].priority).toBe("hoch");
    expect(inboxOnly.cards[0].type).toBe("repo");
    expect(inboxOnly.cards[0].preview).toContain("MIT-Bibliothek");
    expect(inboxOnly.cards[0].content).toContain("Detailbeschreibung");

    const obsidianOnly = await getMuseResearch({
      source: "obsidian",
      inboxDir,
      obsidianDir,
    });
    expect(obsidianOnly.cards).toHaveLength(1);
    expect(obsidianOnly.cards[0].title).toBe("Dein Weg zum Profi-Niveau");
    expect(obsidianOnly.cards[0].source).toBe("obsidian");

    const all = await getMuseResearch({
      source: "all",
      inboxDir,
      obsidianDir,
    });
    expect(all.cards).toHaveLength(2);
    expect(all.sources.every((s) => s.available)).toBe(true);
  });

  it("handles missing obsidian directory gracefully without throwing", async () => {
    const inboxDir = await makeTempDir();
    const missingObsidian = path.join(inboxDir, "does-not-exist");

    const res = await getMuseResearch({
      source: "obsidian",
      inboxDir,
      obsidianDir: missingObsidian,
    });

    expect(res.cards).toEqual([]);
    const obsStatus = res.sources.find((s) => s.id === "obsidian");
    expect(obsStatus?.available).toBe(false);
    expect(obsStatus?.error).toBe("Directory not found");
  });
});
