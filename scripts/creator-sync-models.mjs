import { readFileSync, writeFileSync } from 'node:fs';

const read = url => readFileSync(url, 'utf8');
const models = JSON.parse(read(new URL('../frontend/config/creator-credit-models.json', import.meta.url)));
const catalog = JSON.parse(read(new URL('../frontend/config/engine-catalog.json', import.meta.url)));
const ids = new Set();
const pairs = [];

for (const model of models) {
  const engine = catalog.find(entry => entry.engineId === model?.engineId)?.engine;
  if (!engine || !/^[a-z0-9][a-z0-9-]*$/.test(model.engineId) || ids.has(model.engineId) ||
      typeof model.label !== 'string' || !model.label.trim() || !Array.isArray(model.resolutions) || !model.resolutions.length) {
    throw new Error('Each creator model requires a unique catalogue ID, a label and explicit resolutions.');
  }
  ids.add(model.engineId);
  const seen = new Set();
  for (const resolution of model.resolutions) {
    if (typeof resolution !== 'string' || !/^(?:[0-9]+(?:\.[0-9]+)?[pk]|[0-9]+x[0-9]+)$/i.test(resolution) ||
        !engine.resolutions.includes(resolution) || seen.has(resolution)) {
      throw new Error(`Invalid or duplicated resolution for ${model.engineId}: ${resolution}`);
    }
    seen.add(resolution);
    pairs.push(`('${model.engineId}', '${resolution}')`);
  }
}

const expression = pairs.length ? 'COALESCE((engine_id, output_resolution) IN (\n    ' + pairs.join(',\n    ') + '\n  ), false)' : 'false';
const sql = `CREATE OR REPLACE FUNCTION creator_wallet_generation_eligible(engine_id text, output_resolution text)
RETURNS boolean LANGUAGE sql IMMUTABLE AS $$
  SELECT ${expression}
$$;`;

if (process.argv.length === 2) {
  process.stdout.write(sql + '\n');
} else if (process.argv.length === 3 && process.argv[2] === '--sync-pilot') {
  const migration = new URL('../neon/migrations/111_creator_wallet.sql', import.meta.url);
  const current = read(migration);
  const pattern = /^CREATE OR REPLACE FUNCTION creator_wallet_generation_eligible\([^;]+?^\$\$;/gm;
  if (Array.from(current.matchAll(pattern)).length !== 1) throw new Error('Expected exactly one pilot funding function.');
  writeFileSync(migration, current.replace(pattern, () => sql));
} else {
  throw new Error('Use no arguments to print the SQL function or --sync-pilot to update the unpublished migration.');
}
