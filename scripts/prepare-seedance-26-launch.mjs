// Local authoring only. No credentials, network requests, releases or live mutations.
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const path = 'frontend/config/model-registry.json';
const registry = JSON.parse(readFileSync(path, 'utf8'));
const ids = ['seedance-2-6', 'seedance-2-6-flash'];
const [stage, flag, ...rest] = process.argv.slice(2);
if (!['closed', 'standard', 'both'].includes(stage) || (flag && flag !== '--write') || rest.length) {
  throw new Error('Usage: node scripts/prepare-seedance-26-launch.mjs closed|standard|both [--write]');
}
for (const [i, id] of ids.entries()) {
  const entry = registry.models.find(model => model.id === id);
  if (!entry || entry.slug !== id || entry.family !== 'seedance') throw new Error('Check registry identity for ' + id);
  const published = stage === 'both' || (i === 0 && stage === 'standard');
  const policy = entry.publication;
  console.log(id, policy.model.published, '→', published, flag ? '(local)' : '(preview)');
  policy.model = { published, indexable: published };
  policy.examples = { published, includeInFamilyCopy: published, current: published, ...(published && { familyRank: 6 + i }) };
  policy.app = published
    ? { published, discoveryRank: i ? -2.3 : -2.4, variantGroup: 'seedance-2-0', variantLabel: i ? '2.6 Flash' : '2.6', launchBadge: 'new' }
    : { published };
  policy.pricing = published ? { published, featuredScenario: 'seedance-2-family' } : { published };
  policy.sitemap = { published };
  policy.compare.published = policy.compare.indexed = published && i === 0;
}
if (flag) {
  if (process.env.VERCEL || process.env.CI) throw new Error('Author changes in a local checkout only.');
  writeFileSync(path, JSON.stringify(registry, null, 2) + '\n');
  for (const command of ['model:registry:generate', 'engine:catalog', 'model:generate:write', 'model:registry:check']) {
    execFileSync('pnpm', [command], { stdio: 'inherit' });
  }
  execFileSync('pnpm', ['exec', 'tsx', '--tsconfig', 'frontend/tsconfig.json', 'scripts/seedance-26-public-recipes.ts', '--write'], { stdio: 'inherit' });
}
