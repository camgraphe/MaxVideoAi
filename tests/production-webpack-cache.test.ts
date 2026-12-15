import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import test from 'node:test';

type Cache = { type: 'filesystem' | 'memory' } | false;
type Compiler = { context: string; resolve: { alias: Record<string, string> }; cache: Cache };
const next = createRequire(import.meta.url)('../frontend/next.config.js') as {
  experimental: { webpackBuildWorker: boolean; webpackMemoryOptimizations: boolean };
  webpack: (config: Compiler, options: { dev: boolean; nextRuntime?: 'nodejs' | 'edge' }) => Compiler;
};

test('only the single-use Node build avoids serializing the Webpack module graph', () => {
  assert.equal(next.experimental.webpackBuildWorker, true);
  assert.equal(next.experimental.webpackMemoryOptimizations, true);
  const context = resolve('frontend');
  const build = (dev: boolean, nextRuntime: 'nodejs' | 'edge' | undefined, cache: Cache) => {
    const config = next.webpack({ context, cache, resolve: { alias: {} } }, { dev, nextRuntime });
    assert.equal(config.resolve.alias['next-intl/config'], resolve(context, 'i18n/request.ts'));
    return config.cache;
  };
  const disk = { type: 'filesystem' } as const;
  assert.deepEqual(build(false, 'nodejs', disk), { type: 'memory' });
  assert.equal(build(true, 'nodejs', disk), disk);
  assert.equal(build(false, 'edge', disk), disk);
  assert.equal(build(false, undefined, disk), disk);
  assert.equal(build(false, 'nodejs', false), false);
  assert.deepEqual(disk, { type: 'filesystem' });
});
