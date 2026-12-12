import { resolvePublishedOverall, type OverallInputs } from '@/lib/benchmark-overall';
import fs from 'node:fs/promises';
import path from 'node:path';
import { listFalEngines } from '@/config/falEngines';
import type { EngineScoreReviewStatus } from '@/types/engines';

type EngineScoreRow = OverallInputs & { modelSlug?: string; engineId?: string };

function getScoreFileCandidates() {
  return [
    path.join(process.cwd(), 'data', 'benchmarks', 'engine-scores.v1.json'),
    path.join(process.cwd(), '..', 'data', 'benchmarks', 'engine-scores.v1.json'),
  ];
}

function buildVideoEngineIdLookup() {
  const lookup = new Map<string, string>();
  listFalEngines().forEach((entry) => {
    if ((entry.category ?? 'video') === 'image') return;
    lookup.set(entry.id, entry.engine.id);
    lookup.set(entry.modelSlug, entry.engine.id);
    lookup.set(entry.engine.id, entry.engine.id);
    entry.modes.forEach((mode) => lookup.set(mode.falModelId, entry.engine.id));
  });
  return lookup;
}

async function loadAppEngineScores() {
  const lookup = buildVideoEngineIdLookup();
  for (const candidate of getScoreFileCandidates()) {
    try {
      const raw = await fs.readFile(candidate, 'utf8');
      const parsed = JSON.parse(raw) as { scores?: EngineScoreRow[] };
      const scoreMap: Record<string, number> = {};
      const reviewMap: Record<string, EngineScoreReviewStatus> = {};
      (parsed.scores ?? []).forEach((entry) => {
        const key = entry.modelSlug ?? entry.engineId;
        if (!key) return;
        const engineId = lookup.get(key);
        if (!engineId) return;
        const overall = resolvePublishedOverall(entry);
        if (overall != null) {
          scoreMap[engineId] = overall;
          if (entry.reviewStatus === 'editorial-estimated') reviewMap[engineId] = entry.reviewStatus;
        }
      });
      return { scoreMap, reviewMap };
    } catch {
      // Try next candidate path.
    }
  }
  return { scoreMap: {}, reviewMap: {} };
}

export async function loadAppEngineScoreMap(): Promise<Record<string, number>> {
  return (await loadAppEngineScores()).scoreMap;
}

export async function loadAppEngineScoreReviewMap(): Promise<Record<string, EngineScoreReviewStatus>> {
  return (await loadAppEngineScores()).reviewMap;
}
