import path from 'node:path';
import { readFile } from 'node:fs/promises';
import { build } from 'esbuild';

// Keep the real rail, cards, grouping and media components. Only replace the
// authenticated data source, localization context and Next's host adapters.
export async function buildGalleryFixture(options: { feedType?: 'image' | 'video'; variant?: 'mobile' | 'desktop'; count?: number } = {}) {
  const frontend = path.join(process.cwd(), 'frontend');
  const stubs: Record<string, string> = {
    '@/hooks/useRequireAuth': `export function useRequireAuth() { return { user: { id: 'fixture-user' }, loading: false }; }`,
    'next/navigation': `export function useRouter() { return { push() {}, replace() {}, prefetch() {} }; }`,
    '@/lib/authFetch': `export async function authFetch() { throw new Error('Unexpected network request in gallery fixture'); }`,
    '@/lib/api': `
      export function useInfiniteJobs() { return window.galleryFeed; }
      export function useEngines() { return { data: { engines: [] } }; }
      export async function saveImageToLibrary() {}
    `,
    '@/lib/i18n/I18nProvider': `
      const t = (_key, fallback) => fallback;
      export function useI18n() { return { t, locale: 'en' }; }
    `,
    'next/link': `import React from 'react'; export default function Link({prefetch, ...props}) { return React.createElement('a', props); }`,
    'next/image': `import React from 'react'; export default function Image({fill, priority, unoptimized, ...props}) { return React.createElement('img', props); }`,
  };
  const bundle = await build({
    absWorkingDir: frontend, bundle: true, format: 'iife', platform: 'browser', jsx: 'automatic',
    define: { 'process.env.NODE_ENV': '"test"', 'process.env.S3_PUBLIC_BASE_URL': 'undefined', 'process.env.S3_BUCKET': 'undefined', 'process.env.S3_REGION': 'undefined' }, write: false, outfile: 'gallery-fixture.js',
    tsconfig: path.join(frontend, 'tsconfig.json'),
    plugins: [{ name: 'gallery-host-adapters', setup(builder) {
      // esbuild does not run Next's styled-jsx transform. Keep the real style and
      // component; remove only its compile-time marker before React sees the DOM.
      builder.onLoad({ filter: /(?:ProcessingOverlay|GenerationPendingArtwork|GenerationPendingStatus)\.tsx$/ }, async (args) => ({
        contents: (await readFile(args.path, 'utf8')).replace(/<style jsx>/g, '<style>'),
        loader: 'tsx',
        resolveDir: path.dirname(args.path),
      }));
      builder.onResolve({ filter: /.*/ }, (args) => args.path in stubs ? { path: args.path, namespace: 'gallery-host' } : undefined);
      builder.onLoad({ filter: /.*/, namespace: 'gallery-host' }, (args) => ({ contents: stubs[args.path], loader: 'jsx', resolveDir: frontend }));
    } }],
    stdin: { loader: 'tsx', resolveDir: frontend, contents: `
      import React, { act } from 'react';
      import { createRoot } from 'react-dom/client';
      import { GalleryRail } from './components/GalleryRail';
      import { groupJobsIntoSummaries } from './lib/job-groups';
      import { buildPendingGroup, buildCompletedGroup } from './app/(core)/(workspace)/app/image/_lib/image-workspace-history';
      const root = createRoot(document.getElementById('root'));
      const noop = () => {};
      let feedType = ${JSON.stringify(options.feedType ?? 'video')};
      const engine = feedType === 'image' ? { id: 'seedream-5-0', label: 'Seedream 5.0' } : { id: 'fixture', label: 'Fixture' };
      const newer = { jobId: 'newer', groupId: 'newer', engineId: engine.id, engineLabel: engine.label, surface: feedType, durationSec: 5, prompt: 'Newer render', createdAt: '2026-09-06T20:02:00Z', status: 'pending', message: 'IN_PROGRESS' };
      const older = { ...newer, jobId: 'older', groupId: 'older', durationSec: 8, prompt: 'Older render', createdAt: '2026-09-06T20:01:00Z' };
      let isValidating = false, size = 1;
      let background = [];
      let current = [newer, older].slice(0, ${options.count ?? 2});
      let active = current;
      function render() {
        window.galleryFeed = { data: [{ jobs: current }], size, stableJobs: current, mutate: noop, setSize: noop, isLoading: false, isValidating };
        const activeGroups = feedType === 'image' ? active.map(job => {
          const props = { id: job.jobId, engineId: job.engineId, engineLabel: job.engineLabel, prompt: job.prompt, createdAt: Date.parse(job.createdAt), count: 1 };
          return job.status === 'completed' ? buildCompletedGroup({ ...props, images: [{ url: 'https://fixture.invalid/image.png', thumbUrl: 'https://fixture.invalid/thumb.webp' }], aspectRatio: '1:1' }) : buildPendingGroup(props);
        }) : groupJobsIntoSummaries(active, { includeSinglesAsGroups: true }).groups.map(group => ({ ...group, source: 'active' }));
        root.render(<GalleryRail engine={engine} engineRegistry={[engine]} activeGroups={activeGroups} feedType={feedType} variant=${JSON.stringify(options.variant ?? 'desktop')} />);
      }
      window.galleryFixture = {
        act,
        render,
        completeNewer() {
          const completed = { ...newer, status: 'completed', ...(feedType === 'image' ? { renderIds: ['https://fixture.invalid/image.png'], thumbUrl: 'https://fixture.invalid/thumb.webp', aspectRatio: '1:1' } : { videoUrl: '/fixture.mp4' }) };
          current = [completed, older, ...background]; active = [older, ...background]; render();
        },
        revalidate(value) { isValidating = value; render(); },
        loadNextPage() { size = 2; isValidating = true; render(); },
        refresh() { current = current.map(job => ({ ...job })); render(); },
        reset(type = 'video', count = 2) {
          feedType = type;
          background = Array.from({ length: Math.max(0, count - 2) }, (_, index) => ({ ...older, jobId: 'background-' + index, groupId: 'background-' + index, durationSec: index + 9, createdAt: '2026-09-06T19:0' + (5 - index) + ':00Z' }));
          current = [newer, older, ...background]; active = current; render();
        },
        unmount() { root.unmount(); },
      };
    ` },
  });
  return bundle.outputFiles[0].text;
}
