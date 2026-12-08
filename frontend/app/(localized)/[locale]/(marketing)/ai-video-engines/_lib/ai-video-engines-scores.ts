import fs from 'node:fs/promises';
import path from 'node:path';
import type { AppLocale } from '@/i18n/locales';
import { getBenchmarkLaunchScoreDisplay, type BenchmarkLaunchScoreDisplay } from '@/lib/benchmark-launch-reviews';

type EngineScoreRow = {
  modelSlug?: string;
  engineId?: string;
  fidelity?: number | null;
  motion?: number | null;
  consistency?: number | null;
  reviewStatus?: string;
};

type HubEngineScores = { scores: Map<string, number>; reviews: Record<string, 'editorial-estimated'>; launchScores: BenchmarkLaunchScoreDisplay };

function computeOverallFromScore(score?: EngineScoreRow | null) {
  if (!score) return null;
  const values = [score.fidelity, score.motion, score.consistency].filter(
    (value): value is number => typeof value === 'number'
  );
  if (!values.length) return null;
  const avg = values.reduce((sum, value) => sum + value, 0) / values.length;
  return Math.round(avg * 10) / 10;
}

export async function loadHubEngineScoreData(locale: AppLocale = 'en'): Promise<HubEngineScores> {
  // The selector uses only the historical score map for ordering.
  const launchScores = getBenchmarkLaunchScoreDisplay(locale);
  const candidates = [
    path.join(process.cwd(), 'data', 'benchmarks', 'engine-scores.v1.json'),
    path.join(process.cwd(), '..', 'data', 'benchmarks', 'engine-scores.v1.json'),
  ];
  for (const candidate of candidates) {
    try {
      const raw = await fs.readFile(candidate, 'utf8');
      const parsed = JSON.parse(raw) as { scores?: EngineScoreRow[] };
      const map = new Map<string, number>();
      const reviews: Record<string, 'editorial-estimated'> = {};
      (parsed.scores ?? []).forEach((entry) => {
        const key = entry.modelSlug ?? entry.engineId;
        if (!key) return;
        if (entry.reviewStatus === 'editorial-estimated') reviews[key] = entry.reviewStatus;
        const overall = computeOverallFromScore(entry);
        if (overall != null) {
          map.set(key, overall);
        }
      });
      return { scores: map, reviews, launchScores };
    } catch {
      // Try next candidate path.
    }
  }
  return { scores: new Map(), reviews: {}, launchScores };
}

export async function loadHubEngineScoreMap(): Promise<Map<string, number>> {
  return (await loadHubEngineScoreData()).scores;
}
