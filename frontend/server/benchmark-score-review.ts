import path from 'node:path';
import { readFile } from 'node:fs';
import { getBenchmarkScoreReviewCopy, type BenchmarkScoreReview } from '@/lib/benchmark-score-review';
import { getPublicEvidenceUrl } from '@/lib/seo/public-evidence-url';
import type { AppLocale } from '@/i18n/locales';
import { hasEditorialOverall } from '@/lib/benchmark-overall';

export type BenchmarkScoreReviewMetadata = {
  reviewStatus?: string;
  editorialOverall?: number;
  evidenceFile?: string;
  reviewSourceUrl?: string;
};

// Server component development traces can include values of awaited promises.
// Only the public text may leave this reader, including in those traces.
function readDisclosure(filename: string): Promise<Partial<Record<AppLocale, string>>> {
  return new Promise((resolve, reject) => {
    readFile(filename, 'utf8', (error, raw) => {
      if (error) return reject(error);
      try {
        resolve(JSON.parse(raw).publicCopy ?? {});
      } catch (parseError) {
        reject(parseError);
      }
    });
  });
}

export async function loadBenchmarkScoreReview(metadata: BenchmarkScoreReviewMetadata): Promise<BenchmarkScoreReview | null> {
  if (metadata.reviewStatus !== 'editorial-estimated') return null;
  let publicCopy: Partial<Record<AppLocale, string>> = {};
  if (metadata.evidenceFile && /^[a-z0-9][a-z0-9.-]*\.json$/.test(metadata.evidenceFile)) {
    for (const base of [process.cwd(), path.join(process.cwd(), '..')]) {
      try {
        publicCopy = await readDisclosure(path.join(base, 'data', 'benchmarks', metadata.evidenceFile));
        break;
      } catch {
        // Preserve an explicit estimate disclosure even when evidence is unavailable.
      }
    }
  }
  const disclosure = Object.fromEntries((['en', 'fr', 'es'] as const).map((locale) => [
    locale,
    typeof publicCopy[locale] === 'string' && publicCopy[locale].trim() ? publicCopy[locale] : getBenchmarkScoreReviewCopy(locale).fallback,
  ])) as Record<AppLocale, string>;
  const sourceUrl = getPublicEvidenceUrl(metadata.reviewSourceUrl);
  return {
    status: 'editorial-estimated',
    ...(hasEditorialOverall(metadata) ? { assigned: true } : {}),
    disclosure,
    sourceUrl: sourceUrl && new URL(sourceUrl).protocol === 'https:' ? sourceUrl : null,
  };
}
