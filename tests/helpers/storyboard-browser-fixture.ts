import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { canonicalPromptDraft, promptSessionScope } from '../../frontend/src/lib/prompt-assistance/session';
import { extractStoryboardGeneratorDraftFromPrompt } from '../../frontend/lib/storyboard-generator-handoff';
import { scriptFields, storyboardScriptSchema, type StoryboardScript } from '../../frontend/lib/storyboard-script';
import { HIGH_TIDE_SHEET, storyboardIllustration } from '../../frontend/lib/storyboard-sample-sheet';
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
    'next/link': `export default function Link({children, href, prefetch, ...props}){return <a {...props} href={href}>{children}</a>}`,
    'next/navigation': `export const useRouter = () => ({push:href=>window.destination=href}); export const usePathname = () => '/app/tools/storyboard'; export const useSearchParams=()=>new URLSearchParams(location.search);`,
    'next/image': `export default function Image({priority,fill,unoptimized,style,sizes,...props}){return <img {...props} style={{...style,...(fill?{position:'absolute',inset:0,width:'100%',height:'100%'}:{})}}/>}`,
    // Keep the real navigation and sticky offsets. An empty host otherwise
    // gives the inspector room that is occupied by navigation on a phone.
    '@/components/AppSidebar': `import { AppNavigation } from '@/components/app/AppNavigation.client';
      export const AppSidebar = () => <>
        <aside className="app-sidebar sticky top-[var(--header-height)] hidden h-[calc(100dvh-var(--header-height))] shrink-0 md:flex">
          <AppNavigation variant="rail" studioVisible />
        </aside>
        <AppNavigation variant="mobile" studioVisible />
      </>;`,
    '@/components/HeaderBar': `export const HeaderBar = () =>
      <header className="app-connected-header"><strong>MaxVideoAI</strong><span>Local test · Simulated account</span></header>;`,
    '@/hooks/useRequireAuth': `export const useRequireAuth = () => ({loading:false,user:{id:'owner'},session:{access_token:'local-fixture'}});`,
    '@/lib/i18n/I18nProvider': `export const useI18n=()=>({locale:window.fixtureConfig.locale,t:(key, fallback)=>key==='workspace.storyboard'?window.fixtureConfig.strings:fallback});`,
    '@/content/feature-flags': `export const FEATURES={workflows:{toolsSection:true},studio:{maxVideoAiEditor:true}};`,
    '@/lib/authFetch': `export const authFetch=(url,init)=>window.fetch(url,init);`,
    '@/lib/api': `export {runImageGeneration} from './lib/api-generation';export const saveImageToLibrary=async()=>{};export const hideJob=async()=>{};`,
    './storyboard/_components/StoryboardReferenceLibraryModal': `export const StoryboardReferenceLibraryModal=()=>null;`,
  } });
}

/** All media, status and model responses are local. Images illustrate the UI only. */
// Deterministic test estimates only. PostgreSQL cases cover actual tariff calculation.
function storyboardTestEstimate(body: ImageGenerationRequest & { storyboardSelection?: { quantity: number; frameCount: number } }) {
  const size = body.customImageSize;
  const small = size ? Math.max(size.width, size.height) <= 2048 : /^(2048x1152|1152x2048)$/.test(body.resolution ?? '');
  const selection = body.storyboardSelection ?? (body.storyboardOperation?.kind === 'edit' &&
    body.storyboardOperation.render === 'selection' ? {
      frameCount: extractStoryboardGeneratorDraftFromPrompt(body.prompt).frameCount ?? 6,
      quantity: body.storyboardOperation.panels?.length ?? 0,
    } : undefined);
  const fees = selection?.frameCount === 4 ? [22, 8, 16, 22] : selection?.frameCount === 8 ? [22, 8, 8, 8, 13] : [22, 10, 10, 12, 12];
  const native = size && ({
    '2160x2560': { sheet: 27, high: 69, edits: [18, 8, 12, 12, 12] },
    '1296x1536': { sheet: 15, high: 51, edits: [10, 8, 8, 10, 10] },
    '2304x2592': { sheet: 33, high: 123, edits: [22, 8, 12, 12, 12] },
    '1152x1296': { sheet: 18, high: 66, edits: [12, 8, 8, 8, 8] },
  } as Record<string,{sheet:number;high:number;edits:number[]}>)[`${Math.min(size.width,size.height)}x${Math.max(size.width,size.height)}`];
  const edit = body.source === 'storyboard_edit';
  const totalCents = native
    ? edit ? native.edits[selection?.quantity ?? 0] : body.quality === 'high' ? native.high : native.sheet
    : edit ? (small ? 8 : fees[selection?.quantity ?? 0]) : small ? 12 : body.quality === 'high' ? 123 : 33;
  return body.metadata?.storyboard?.targetModel === 'kling' && body.metadata.storyboard.role === 'board'
    ? { totalCents: totalCents + 12, currency: 'USD', meta: { storyboard_kling_first_frame_total_cents: 12 } }
    : { totalCents, currency: 'USD' };
}

export async function storyboardBrowserNetwork(page: Page) {
  type Output = {
    id: string;
    jobId: string;
    url: string;
    thumbUrl: string;
    width: number;
    height: number;
    status: 'ready';
    kind: 'image';
    ref: { type: 'job-output'; outputId: string; jobId: string; kind: 'image' };
    storyboard: ReturnType<typeof extractStoryboardGeneratorDraftFromPrompt>;
  };
  const history: Output[] = [];
  const saved: { jobId: string; version: number; script: StoryboardScript }[] = [];
  const secondBoardFiles = new Set<string>();
  const plannedSheets = new Map<string, string>();
  const submissions: ImageGenerationRequest[] = [];
  const turns: PromptAssistanceRequest[] = [];
  const sessions = new Map<string, unknown>();
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route(/^https:\/\//, route => route.abort());
  await page.route('**/assets/branding/logo-mark.svg', route => route.fulfill({
    path: join('frontend/public/assets/branding/logo-mark.svg'), contentType: 'image/svg+xml',
  }));
  await page.route('**/*.webp*', route => {
    const file = new URL(route.request().url()).pathname.split('/').pop()!;
    const asset = plannedSheets.get(file) ?? (secondBoardFiles.has(file)
      ? join('tests/fixtures/storyboard/high-tide-passenger.webp')
      : /^(high-tide-v3-[468]-(?:landscape|portrait)(?:-(?:rescue|gate|key))?|tide-0[1-8])\.webp$/.test(file)
        ? join('frontend/public/assets/tools/atelier-v1', file)
        : join('frontend/public', HIGH_TIDE_SHEET));
    return route.fulfill({ contentType: 'image/webp', path: asset });
  });
  await page.route('**/api/**', async route => {
    const url = new URL(route.request().url());
    if (url.pathname === '/api/images/estimate') return route.fulfill({
      json: { ok: true, pricing: storyboardTestEstimate(route.request().postDataJSON()) },
    });
    if (url.pathname === '/api/images/generate') {
      const body = route.request().postDataJSON() as ImageGenerationRequest;
      const pricing = storyboardTestEstimate(body);
      submissions.push(body);
      const jobId = body.jobId;
      if (!jobId) throw new Error('Expected a stable id for each board');
      const operation = body.storyboardOperation;
      const parent = history.find(item => item.jobId === operation?.parentJobId)?.storyboard;
      const sequence = operation && parent?.durationSec ? linkedStoryboardSequence(operation, parent.durationSec, parent.sequence) : undefined;
      const storyboard = { ...extractStoryboardGeneratorDraftFromPrompt(body.prompt), ...(body.storyboardScript && scriptFields(body.storyboardScript)), sequence };
      const file = jobId + '.webp';
      if (body.storyboardScript?.plannedBoards === 3 && storyboard.frameCount === 6) {
        const part = sequence?.number === 2 ? 'key' : sequence?.number === 3 ? 'gate' : 'rescue';
        const sample = storyboardIllustration(6, storyboard.orientation === 'portrait', part);
        plannedSheets.set(file, join('frontend/public', sample.src));
      } else if (sequence?.number === 2) secondBoardFiles.add(file);
      const size = secondBoardFiles.has(file) ? { width: 1672, height: 941 } : body.customImageSize ?? { width: 3840, height: 1600 };
      const image = { url: url.origin + '/renders/' + file, ...size, thumbUrl: url.origin + '/thumb/' + file };
      const id = 'output-' + jobId;
      history.unshift({ id, jobId, ...image, status: 'ready', kind: 'image', ref: { type: 'job-output', outputId: id, jobId, kind: 'image' }, storyboard });
      return route.fulfill({ json: { ok: true, jobId, mode: 'i2i', pricing, images: [image] } });
    }
    if (url.pathname === '/api/media-library/recent-outputs') return route.fulfill({ json: { ok: true, outputs: history, hasMore: false } });
    if (url.pathname === '/api/tools/storyboard/script' && route.request().method() === 'PUT') {
      const row = route.request().postDataJSON() as typeof saved[number];
      const board = history.find(output => output.jobId === row.jobId);
      if (!board) return route.fulfill({ status: 404 });
      if ((board.storyboard.scriptVersion ?? 0) !== row.version) return route.fulfill({ status: 409 });
      const script = storyboardScriptSchema.parse(row.script);
      saved.push(row);
      const version = row.version + 1;
      board.storyboard = { ...board.storyboard, ...scriptFields(script), scriptVersion: version };
      return route.fulfill({ json: { ok: true, version } });
    }
    if (url.pathname === '/api/prompt-assistance') {
      if (route.request().method() === 'GET' && url.searchParams.has('sessionId') && !sessions.has(url.searchParams.get('sessionId')!))
        return route.fulfill({ status:404, json:{ ok:false, error:'SESSION_NOT_FOUND' } });
      if (route.request().method() === 'GET') return route.fulfill({ json: {
        ok: true, result: url.searchParams.has('sessionId') ? sessions.get(url.searchParams.get('sessionId')!) : initialStatus,
      } });
      const { request } = route.request().postDataJSON() as { request: PromptAssistanceRequest };
      turns.push(request);
      const editor = request.draft.storyboard?.editor;
      const reply = { reply: 'Synthetic response', text: request.message === 'Write a line'
        ? 'AUDIO 2 | June | Hold that train! | A distant whistle.'
        : request.message === 'Show the conductor from the train.'
        ? '3. Reverse angle. The conductor sees her from the train.'
        : request.message === 'Refine the video prompt'
        ? editor?.videoPrompt + '\nKeep motion fluid.'
        : (editor?.selected.length
          ? ['Remove the train.', 'She opens the door.', 'Replace the setting.', 'Show the sky.', 'Change the time of day.', 'She drops her bag.']
          : ['She turns.', 'She runs.', 'Track the train.', 'Water splashes.', 'She boards.', 'Look outside.']).map((line, i) => `${i + 1}. ${line}`).join('\n') };
      const prior = sessions.get(request.sessionId) as { turns: unknown[] } | undefined;
      sessions.set(request.sessionId, { sessionId: request.sessionId, scope: promptSessionScope(request.draft),
        status: 'active', turns: [...(prior?.turns ?? []), { requestId: request.requestId, message: request.message, reply: reply.reply }], pending: null,
        proposal: { text: reply.text, draftFingerprint: createHash('sha256').update(canonicalPromptDraft(request.draft)).digest('hex') },
      });
      return route.fulfill({ json: { ok: true, result: { sessionId: request.sessionId, requestId: request.requestId,
        draftRevision: request.draftRevision, target: 'prompt', message: request.message, state: 'complete', reply, assistance: initialStatus } } });
    }
    errors.push('Unexpected request ' + url.pathname);
    return route.fulfill({ status: 404 });
  });
  return { submissions, turns, errors, saved, history };
}
