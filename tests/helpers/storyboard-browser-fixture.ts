import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { canonicalPromptDraft } from '../../frontend/src/lib/prompt-assistance/session';
import { extractStoryboardGeneratorDraftFromPrompt } from '../../frontend/lib/storyboard-generator-handoff';
import { linkedStoryboardSequence } from '../../frontend/lib/storyboard-sequence';
import type { ImageGenerationRequest } from '../../frontend/types/image-generation';
import type { PromptAssistanceRequest } from '../../frontend/src/lib/prompt-assistance/contract';
import { initialStatus } from './milo-status-fixture';
import { startWorkspaceReferenceFixture } from './workspace-reference-browser-fixture';

const source = `
import { createRoot } from 'react-dom/client';
import StoryboardWorkspace from './src/components/tools/StoryboardWorkspace';
createRoot(document.getElementById('root')).render(<StoryboardWorkspace />);
`;

export function startStoryboardBrowser(locale = 'en') {
  const strings = JSON.parse(readFileSync(join('frontend/messages', locale + '.json'), 'utf8')).workspace.storyboard;
  return startWorkspaceReferenceFixture({ source, config: { strings, locale }, assistanceLive: true, hostModules: {
    'next/link': `export default function Link({children, href}){return <a href={href}>{children}</a>}`,
    'next/navigation': `export const useRouter = () => ({push:href=>window.destination=href}); export const usePathname = () => '/app/tools/storyboard'; export const useSearchParams=()=>new URLSearchParams(location.search);`,
    'next/image': `export default function Image({priority,fill,unoptimized,style,sizes,...props}){return <img {...props} style={{...style,...(fill?{position:'absolute',inset:0,width:'100%',height:'100%'}:{})}}/>}`,
    '@/components/AppSidebar': `export const AppSidebar = () => null;`,
    '@/components/HeaderBar': `export const HeaderBar = () => null;`,
    '@/hooks/useRequireAuth': `export const useRequireAuth = () => ({loading:false,user:{id:'owner'},session:{access_token:'local-fixture'}});`,
    '@/lib/i18n/I18nProvider': `export const useI18n=()=>({locale:window.fixtureConfig.locale,t:(key, fallback)=>key==='workspace.storyboard'?window.fixtureConfig.strings:fallback});`,
    '@/content/feature-flags': `export const FEATURES={workflows:{toolsSection:true}};`,
    '@/lib/authFetch': `export const authFetch=(url,init)=>window.fetch(url,init);`,
    '@/lib/api': `export {runImageGeneration} from './lib/api-generation';export const saveImageToLibrary=async()=>{};export const hideJob=async()=>{};`,
    './storyboard/_components/StoryboardReferenceLibraryModal': `export const StoryboardReferenceLibraryModal=()=>null;`,
  } });
}

/** All media, status and model responses are local. Images illustrate the UI only. */
export async function storyboardBrowserNetwork(page: Page) {
  const history: any[] = [];
  const submissions: ImageGenerationRequest[] = [];
  const turns: PromptAssistanceRequest[] = [];
  const sessions = new Map<string, unknown>();
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route(/^https:\/\//, route => route.abort());
  await page.route('**/*.webp*', route => {
    const file = new URL(route.request().url()).pathname.split('/').pop()!;
    const name = /^(high-tide-board|tide-0[1-8])\.webp$/.test(file) ? file : 'high-tide-board.webp';
    return route.fulfill({ contentType: 'image/webp', path: join('frontend/public/assets/tools/atelier-v1', name) });
  });
  await page.route('**/api/**', async route => {
    const url = new URL(route.request().url());
    const pricing = { totalCents: 42, currency: 'USD' };
    if (url.pathname === '/api/images/estimate') return route.fulfill({ json: { ok: true, pricing } });
    if (url.pathname === '/api/images/generate') {
      const body = route.request().postDataJSON() as ImageGenerationRequest;
      submissions.push(body);
      const jobId = body.jobId;
      const operation = body.storyboardOperation;
      const parent = history.find(item => item.jobId === operation?.parentJobId)?.storyboard;
      const sequence = operation && parent ? linkedStoryboardSequence(operation, parent.durationSec, parent.sequence) : undefined;
      const storyboard = { ...extractStoryboardGeneratorDraftFromPrompt(body.prompt), sequence };
      const image = { url: url.origin + '/renders/' + jobId + '.webp', width: 1920, height: 800, thumbUrl: url.origin + '/thumb/' + jobId + '.webp' };
      const id = 'output-' + jobId;
      history.unshift({ id, jobId, ...image, status: 'ready', kind: 'image', ref: { type: 'job-output', outputId: id, jobId, kind: 'image' }, storyboard });
      return route.fulfill({ json: { ok: true, jobId, mode: 'i2i', pricing, images: [image] } });
    }
    if (url.pathname === '/api/media-library/recent-outputs') return route.fulfill({ json: { ok: true, outputs: history, hasMore: false } });
    if (url.pathname === '/api/prompt-assistance') {
      if (route.request().method() === 'GET') return route.fulfill({ json: {
        ok: true, result: url.searchParams.has('sessionId') ? sessions.get(url.searchParams.get('sessionId')!) : initialStatus,
      } });
      const { request } = route.request().postDataJSON() as { request: PromptAssistanceRequest };
      turns.push(request);
      const reply = { reply: 'Synthetic response', text: request.draft.surface === 'image'
        ? ['She turns.', 'She runs.', 'Track the train.', 'Water splashes.', 'She boards.', 'Look outside.'].map((line, i) => `${i + 1}. ${line}`).join('\n')
        : request.draft.text + '\nKeep motion fluid.' };
      sessions.set(request.sessionId, { sessionId: request.sessionId, scope: `${request.draft.surface}:storyboard`,
        status: 'active', turns: [{ requestId: request.requestId, message: request.message, reply: reply.reply }], pending: null,
        proposal: { text: reply.text, draftFingerprint: createHash('sha256').update(canonicalPromptDraft(request.draft)).digest('hex') },
      });
      return route.fulfill({ json: { ok: true, result: { sessionId: request.sessionId, requestId: request.requestId,
        draftRevision: request.draftRevision, target: 'prompt', message: request.message, state: 'complete', reply, assistance: initialStatus } } });
    }
    errors.push('Unexpected request ' + url.pathname);
    return route.fulfill({ status: 404 });
  });
  return { submissions, turns, errors };
}
