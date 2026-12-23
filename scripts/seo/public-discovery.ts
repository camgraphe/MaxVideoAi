import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import type { AppLocale } from '../../frontend/i18n/locales';
import roster from '../../frontend/config/model-roster.json';
import { getCanonicalPathEntries, buildModelRouteEntriesFromRoster } from '../../frontend/lib/sitemap/route-discovery';
import { LOCALES } from '../../frontend/lib/sitemap/types';
import { localizePathFromEnglish } from '../../frontend/lib/i18n/paths';
import { getVideoBackgroundGuide } from '../../frontend/app/tools/video-background-changer/_lib/page-data';
import { getModelComparisonArchive } from '../../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-comparison-archive';
import { getLocalizedModelData } from '../../frontend/lib/examples/modelLandingData';
import { isSafeTrainingPageTarget } from '../../frontend/lib/seo/training-crawl-policy';
import { editorialDay } from '../../frontend/lib/seo/iso-date';
import { BENCHMARK_LAUNCH_REVIEWS } from '../../frontend/lib/benchmark-launch-reviews';
import { scores } from '../../data/benchmarks/engine-scores.v1.json';
import { specs } from '../../data/benchmarks/engine-key-specs.v1.json';

const galleryFile = 'frontend/config/gallery-public-links.json';
const policyFile = 'frontend/config/ai-training-public-policy.json';
const datesFile = 'frontend/config/public-content-revisions.json';
const readJson = (file: string) => JSON.parse(readFileSync(file, 'utf8'));
type Revision = [day: string, fingerprint: string];
type Index = Record<string, Partial<Record<AppLocale, Revision>>>;

// Only durable, published inputs. An estimate, traffic sample, deployment,
// latency refresh or file mtime must never move any editorial date.
function editorialSources() {
  const galleries = Object.fromEntries(LOCALES.map(locale => [locale, getLocalizedModelData(locale)]));
  const models = new Map(buildModelRouteEntriesFromRoster(roster).map(entry => [entry.englishPath, entry]));
  const scoreBySlug = new Map(scores.map(row => [row.modelSlug, row]));
  const specBySlug = new Map(specs.map(row => [row.modelSlug, row]));
  const launchBySlug = new Map(BENCHMARK_LAUNCH_REVIEWS.map(row => [row.modelSlug, row]));
  function benchmark(slug: string) {
    const score = scoreBySlug.get(slug);
    const spec = specBySlug.get(slug);
    const launch = launchBySlug.get(slug);
    return score || spec || launch ? { score, spec, launch } : undefined;
  }
  return (path: string, locale: AppLocale) => {
    const slug = path.split('/').pop()!;
    if (models.has(path)) {
      const copy = readJson(`content/models/${locale}/${slug}.json`);
      const archive = getModelComparisonArchive(slug, locale);
      return archive ? { copy, archive } : copy;
    }
    if (path === '/tools' && locale === 'en') return { backgroundGuide: getVideoBackgroundGuide(locale) };
    if (path.startsWith('/examples/')) return galleries[locale][slug];
    if (/^\/ai-video-engines\/[^/]+-vs-[^/]+$/.test(path)) {
      const file = `content/comparisons/${slug}.json`;
      return {
        copy: existsSync(file) ? readJson(file)[locale] : undefined,
        pair: slug.split('-vs-').map(benchmark),
      };
    }
    return undefined;
  };
}

function serialize(dates: Index) {
  const entries = Object.keys(dates).sort().map(key => `  ${JSON.stringify(key)}: ${JSON.stringify(dates[key])}`);
  return `{\n${entries.join(',\n')}\n}\n`;
}

export async function reviewPublicDiscovery(options: { write?: boolean; day?: string; preserve?: boolean } = {}) {
  const { write, day, preserve } = options;
  if (day && (preserve || editorialDay(day) !== day)) throw new Error('Supply one valid, nonfuture YYYY-MM-DD or --preserve.');
  const policy = readJson(policyFile);
  const old: Index = readJson(datesFile);
  const dates: Index = {};
  const changes: string[] = [];
  const unresolved: string[] = [];
  const targets = new Set(['/llms.txt']);
  const { pagination } = readJson(galleryFile);
  for (const target of pagination) {
    if (!isSafeTrainingPageTarget(target) || !target.includes('?page=')) throw new Error(`Review gallery pagination: ${target}`);
    targets.add(target);
  }
  const source = editorialSources();
  const routes = [...await getCanonicalPathEntries('source'), ...buildModelRouteEntriesFromRoster(roster)];
  for (const { englishPath, locales } of routes) {
    // Legal documents, watch IDs, apps and media are outside the training inventory.
    if (englishPath === '/legal' || englishPath.startsWith('/legal/') || englishPath === '/return-policy') continue;
    for (const locale of locales ?? LOCALES) {
      const target = localizePathFromEnglish(locale, englishPath);
      if (!isSafeTrainingPageTarget(target)) throw new Error(`Review training eligibility for ${target}`);
      targets.add(target);
      const data = source(englishPath, locale);
      if (!data) continue;
      const hash = createHash('sha256').update(JSON.stringify(data)).digest('hex').slice(0, 20);
      const previous = old[englishPath]?.[locale];
      const changed = !previous || previous[1] !== hash;
      if (changed) changes.push(target);
      const date = changed && !preserve ? day : previous?.[0];
      if (!date || date !== editorialDay(date) || (previous && date < previous[0])) {
        unresolved.push(target);
        continue;
      }
      dates[englishPath] ??= {};
      dates[englishPath][locale] = [date, hash];
    }
  }
  const pages = [...targets].sort();
  const policyChanged = JSON.stringify(pages) !== JSON.stringify(policy.pageTargets);
  if (unresolved.length) throw new Error(
    `${unresolved.length} dates need review (${unresolved.slice(0, 8).join(', ')}). ` +
    'See docs/seo/public-dates.md. Use pnpm seo:discovery --write --date YYYY-MM-DD for a substantive revision ' +
    'or --write --preserve to acknowledge a non-editorial change to existing pages.'
  );
  const datesChanged = serialize(dates) !== readFileSync(datesFile, 'utf8');
  if (write) {
    if (datesChanged) writeFileSync(datesFile, serialize(dates));
    if (policyChanged) writeFileSync(policyFile, JSON.stringify({ ...policy, pageTargets: pages }, null, 2) + '\n');
  } else if (policyChanged || datesChanged) {
    throw new Error('Public inventory changed. Run pnpm seo:discovery --write and inspect the exact changes.');
  }
  return { pageTargets: pages.length, revisions: Object.keys(dates).length, changes };
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const args = process.argv.slice(2);
  const i = args.indexOf('--date');
  reviewPublicDiscovery({ write: args.includes('--write'), day: i === -1 ? undefined : args[i + 1], preserve: args.includes('--preserve') })
    .then(summary => console.log(summary))
    .catch(error => { console.error(error.message); process.exitCode = 1; });
}
