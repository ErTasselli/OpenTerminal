import { Router } from "express";
import { getQmStatus } from "../providers/qmStatus.js";
import { getMuseResearch, type MuseSourceFilter } from "../providers/museResearch.js";
import { tracked } from "../providers/registry.js";

export const qmRouter = Router();

// Strictly READ-ONLY endpoints for Robert's local QM desk (BTC paper + Muse/Obsidian).
qmRouter.get("/status", async (_req, res) => {
  try {
    const data = await tracked("qm-status", () => getQmStatus());
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "Failed to load QM status" });
  }
});

qmRouter.get("/muse", async (req, res) => {
  const rawSource = String(req.query.source ?? "inbox").toLowerCase();
  const source: MuseSourceFilter =
    rawSource === "obsidian" || rawSource === "all" ? rawSource : "inbox";

  try {
    const data = await tracked("muse-research", () => getMuseResearch({ source }));
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "Failed to load Muse research" });
  }
});
