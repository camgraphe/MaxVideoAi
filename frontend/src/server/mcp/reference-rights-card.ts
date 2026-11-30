import { referenceRightsCopy, REFERENCE_RIGHTS_VERSION } from '@/lib/reference-rights';

export const REFERENCE_RIGHTS_CARD = 'ui://maxvideoai/reference-rights-v1.html';

const messages = {
  fr: { account: 'Ouvrir mon compte MaxVideoAI', saved: 'Accord enregistré pour votre compte MaxVideoAI.', canceled: 'Annulé. Vous pouvez continuer à créer avec du texte seul.', resume: 'Reprenez la préparation de ma demande avec référence. Présentez-moi le devis avant toute dépense.' },
  en: { account: 'Open my MaxVideoAI account', saved: 'Reference permissions saved for your MaxVideoAI account.', canceled: 'Canceled. You can still create with text alone.', resume: 'Resume preparing my reference request. Show me the quote before any paid action.' },
  es: { account: 'Abrir mi cuenta MaxVideoAI', saved: 'Aceptación guardada en tu cuenta MaxVideoAI.', canceled: 'Cancelado. Puedes seguir creando solo con texto.', resume: 'Continúa preparando mi solicitud con referencia. Muéstrame el presupuesto antes de cualquier gasto.' },
};

export function buildReferenceRightsCard() {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<style>:root{color-scheme:light dark;font:15px/1.5 system-ui,sans-serif}body{margin:0;padding:16px}h2{font-size:18px;margin:0}p{margin:10px 0}a{color:LinkText}button{font:inherit;border:1px solid GrayText;border-radius:8px;padding:7px 12px;cursor:pointer}button:disabled{opacity:.55}#accept{background:CanvasText;color:Canvas}#actions{margin-top:14px}a,button{touch-action:manipulation}[hidden]{display:none!important}</style>
</head><body><main><h2 id="title"></h2><p id="rule"></p><a id="terms" target="_blank" rel="noopener noreferrer"></a>
<div id="actions" hidden><button type="button" id="cancel"></button> <button type="button" id="accept"></button></div>
<p role="status" id="status"></p><a id="account" target="_blank" rel="noopener noreferrer" hidden></a></main>
<script>
const copy = ${JSON.stringify(referenceRightsCopy)};
const messages = ${JSON.stringify(messages)};
const version = ${JSON.stringify(REFERENCE_RIGHTS_VERSION)};
const element = id => document.getElementById(id);
let locale = 'en', accountUrl = '', challenge = null, state = 'loading', revision = 0, host = {};
const pending = new Map();
let sequence = 0;
function request(method, params) {
  return new Promise((resolve,reject) => {
    const id = ++sequence;
    const timer = setTimeout(() => { pending.delete(id); reject(new Error('Host unavailable')); }, 8000);
    pending.set(id, {resolve,reject,timer});
    window.parent.postMessage({jsonrpc:'2.0',id,method,params}, '*');
  });
}
function language(value) {
  const code = String(value || '').toLowerCase().split(/[-_]/)[0];
  locale = code === 'fr' || code === 'es' ? code : 'en';
  document.documentElement.lang = locale;
  render();
}
function render() {
  const strings = copy[locale], local = messages[locale];
  element('title').textContent = strings.title;
  element('rule').textContent = strings.rule;
  element('rule').hidden = state === 'accepted' || state === 'canceled';
  const base = accountUrl ? new URL(accountUrl).origin : 'https://maxvideoai.com';
  element('terms').href = base + (locale === 'en' ? '' : '/' + locale) + '/legal/terms#reference-rights';
  element('terms').textContent = strings.terms;
  element('terms').hidden = element('rule').hidden;
  element('accept').textContent = strings.accept;
  element('cancel').textContent = strings.cancel;
  element('actions').hidden = !['ready','saving','retry'].includes(state);
  element('accept').disabled = element('cancel').disabled = state === 'saving';
  element('status').textContent = state === 'accepted' ? local.saved : state === 'canceled' ? local.canceled : state === 'retry' ? strings.error : '';
  element('account').hidden = !accountUrl || !['ready','open_account','retry'].includes(state);
  element('account').textContent = local.account;
  if (accountUrl) element('account').href = accountUrl;
}
function receive(output, metadata) {
  if (!output || typeof output.accountUrl !== 'string') return;
  let url;
  try { url = new URL(output.accountUrl); } catch { return; }
  if (!['https://maxvideoai.com','https://openai-review.maxvideoai.com','https://maxvideoai-mcp-staging.vercel.app'].includes(url.origin)
    || url.pathname !== '/account/reference-rights') return;
  const token = metadata?.challenge || null;
  if (accountUrl === url.href && output.status === 'awaiting_user' && (!token || challenge === token)
    && ['ready','accepted','canceled','saving','retry'].includes(state)) return;
  revision++;
  accountUrl = url.href;
  challenge = token;
  state = output.status === 'accepted' ? 'accepted' : output.status === 'awaiting_user' && token ? 'ready' : 'open_account';
  render();
}
function readGlobals() {
  const api = window.openai;
  if (!api) return;
  if (api.locale) language(api.locale);
  const metadata = api.toolResponseMetadata;
  const result = metadata?.mcp_tool_result || metadata?.call_tool_result;
  receive(result?.structuredContent || api.toolOutput, result?._meta || metadata?._meta || metadata);
}
element('cancel').addEventListener('click', event => {
  if (event.isTrusted && ['ready','retry'].includes(state)) { state = 'canceled'; render(); }
});
element('accept').addEventListener('click', async event => {
  if (!event.isTrusted || !['ready','retry'].includes(state) || !challenge) return;
  const current = revision;
  state = 'saving'; render();
  try {
    const args = {accepted:true,version,locale,challenge};
    const result = window.openai?.callTool
      ? await window.openai.callTool('record_reference_choice', args)
      : await request('tools/call', {name:'record_reference_choice',arguments:args});
    if (current !== revision) return;
    if (result?.isError) throw new Error('Unable to record choice');
    if (result?.structuredContent?.status !== 'accepted') { state = 'open_account'; render(); return; }
    state = 'accepted'; render();
    const text = messages[locale].resume;
    if (window.openai?.sendFollowUpMessage) {
      await window.openai.sendFollowUpMessage({prompt:text}).catch(() => undefined);
    } else if (host.message) {
      await request('ui/message',{role:'user',content:[{type:'text',text}]}).catch(() => undefined);
    } else if (host.updateModelContext) {
      await request('ui/update-model-context',{content:[{type:'text',text}]}).catch(() => undefined);
    }
  } catch { if (current === revision && state === 'saving') { state = 'retry'; render(); } }
});
window.addEventListener('message', event => {
  if (event.source !== window.parent || event.data?.jsonrpc !== '2.0') return;
  const message = event.data;
  if (pending.has(message.id)) {
    const call = pending.get(message.id); pending.delete(message.id); clearTimeout(call.timer);
    if (message.error) call.reject(new Error('Host request failed')); else call.resolve(message.result);
  } else if (message.method === 'ui/notifications/tool-result') {
    receive(message.params?.structuredContent, message.params?._meta);
  } else if (message.method === 'ui/notifications/host-context-changed' && message.params?.locale) {
    language(message.params.locale);
  }
});
window.addEventListener('openai:set_globals', readGlobals);
language(navigator.language);
readGlobals();
request('ui/initialize',{appInfo:{name:'MaxVideoAI reference permissions',version:'1.0.0'},appCapabilities:{},protocolVersion:'2026-01-26'})
  .then(result => { host = result?.hostCapabilities || {}; if(result?.hostContext?.locale) language(result.hostContext.locale);
    window.parent.postMessage({jsonrpc:'2.0',method:'ui/notifications/initialized'}, '*'); }).catch(() => undefined);
</script></body></html>`;
}
