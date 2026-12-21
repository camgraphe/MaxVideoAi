import { parseArgs } from 'node:util';
import registered from '../frontend/config/compare-same-prompt.json' with { type: 'json' };
import hub from '../frontend/config/compare-hub.json' with { type: 'json' };
import { listRuntimeModels } from '../frontend/config/model-runtime.ts';
import { buildCanonicalCompareSlug, getPublishedComparisonSlugs } from '../frontend/lib/compare-hub/data';
import { checkRegisteredSelections, describeLaunchPair, isLaunchVideo, planLaunchComparisons } from './_lib/launch-comparisons';
import type { SamePromptSelection } from '../frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/[slug]/_lib/compare-same-prompt-data';

const source = {
  models: listRuntimeModels(),
  published: new Set(getPublishedComparisonSlugs()),
  featured: hub.popularComparisons.map(pair => buildCanonicalCompareSlug(pair.left, pair.right)),
  registered: registered as Record<string, SamePromptSelection[]>,
};
type Pair = ReturnType<typeof describeLaunchPair>;

async function auditPublic(pairs: Pair[]) {
  if (!process.env.DATABASE_URL || !['0', '1'].includes(process.env.MARKETING_MEDIA_ENABLED ?? '')) {
    throw new Error('Public audit requires DATABASE_URL and explicit MARKETING_MEDIA_ENABLED (0 or 1).');
  }
  const { readPublicComparisonVideos, auditComparisonVideos } = await import('./_lib/launch-comparison-videos');
  const { getDb } = await import('@/lib/db');
  const engines = new Map(source.models.map(model => [model.slug, { modelSlug: model.slug, engineId: model.id }]));
  const targets = pairs.map(pair => {
    const [left, right] = pair.slug.split('-vs-').map(slug => engines.get(slug));
    if (!left || !right) throw new Error('Unresolved pair ' + pair.slug);
    return { pair, left, right };
  });
  if (!targets.length) return [];
  try {
    const videos = await readPublicComparisonVideos(targets.flatMap(t => [t.left, t.right]));
    return targets.map(({ pair, left, right }) => ({
      ...pair, ...auditComparisonVideos(left, right, source.registered[pair.slug] ?? [], videos),
    }));
  } finally {
    await getDb().end();
  }
}

async function main() {
  const { values } = parseArgs({
    args: process.argv.slice(process.argv[2] === '--' ? 3 : 2),
    options: {
      model: { type: 'string' }, pair: { type: 'string', multiple: true },
      'public-videos': { type: 'boolean' }, json: { type: 'boolean' }, summary: { type: 'boolean' },
      help: { type: 'boolean' },
    },
  });
  if (values.help) {
    console.log('pnpm model:comparisons [--model <slug> | --pair <canonical-slug> ...] [--public-videos] [--json]');
    return;
  }
  if (values.model !== undefined && values.pair) throw new Error('Choose a model or a list of pairs.');
  if (values.summary && (values.model !== undefined || values.pair || values['public-videos'] || values.json)) {
    throw new Error('Use --summary alone for the offline registry check.');
  }
  checkRegisteredSelections(source);
  const models = source.models.filter(m => isLaunchVideo(m) &&
    (values.model === undefined ? m.publication.model.published : m.slug === values.model));
  if (values.model !== undefined && models.length === 0) throw new Error('Unknown or inactive video model ' + values.model);
  const plans = values.pair ? [] : models.map(model => planLaunchComparisons(model, source));
  const selected: Pair[] = values.pair ? values.pair.map(slug => {
    if (!source.published.has(slug)) throw new Error('Expected a published canonical pair: ' + slug);
    return describeLaunchPair(slug, source);
  }) : plans.flatMap(plan => [plan.version, plan.competitor].filter((pair): pair is Pair => !!pair));
  const pairs = [...new Map(selected.map(pair => [pair.slug, pair])).values()];
  if (values.summary) {
    const coverage = (key: 'version' | 'competitor') => plans.filter(plan => plan[key]?.published).length;
    console.log(`[launch-comparisons] ${plans.length} current public video models · ${coverage('version')} with a version comparison · ${coverage('competitor')} with a competitor · ${pairs.filter(p => p.registered).length}/${pairs.length} target pairs with configured examples (offline).`);
    console.log('Review a launch with pnpm model:comparisons --model <slug> and add --public-videos to verify media.');
    return;
  }
  if (values['public-videos'] && !values.pair && !values.model) throw new Error('Scope the public read with --model or --pair.');
  const videos = values['public-videos'] ? await auditPublic(pairs) : undefined;
  if (values.json) {
    console.log(JSON.stringify({ plans, pairs: videos ?? pairs }, null, 2));
    return;
  }
  for (const plan of plans) {
    console.log(`${plan.model} · version = ${plan.version?.slug ?? 'no eligible sibling'} · competitor = ${plan.competitor?.slug ?? 'choose a current competitor'}`);
  }
  for (const pair of pairs) {
    const audit = videos?.find(item => item.slug === pair.slug);
    const media = audit
      ? `${audit.publicVideos.join('/')} public videos · ${audit.matches.length} shared prompts · ${audit.verifiedSelections}/${pair.registered} selections verified`
      : `${pair.registered} configured (offline)`;
    console.log(`${pair.slug} · ${pair.published ? pair.locales.join('/') : 'proposal only'} · ${media}`);
  }
}

main().catch(error => {
  console.error(error instanceof Error ? error.message : 'Comparison audit failed');
  process.exitCode = 1;
});
