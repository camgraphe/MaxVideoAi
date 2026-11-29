import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { firstVideoRequest } from '../frontend/components/marketing/mcp/first-video-request';

const DOCS = {
  en: 'content/docs/mcp.mdx',
  fr: 'content/fr/docs/mcp.mdx',
  es: 'content/es/docs/mcp.mdx',
} as const;

const TOOLS = [
  'get_account_status',
  'list_models',
  'get_model_details',
  'recommend_models',
  'calculate_project_budget',
  'list_media',
  'create_reference_upload_link',
  'import_reference_files',
  'prepare_generation',
  'confirm_generation',
  'get_generation_status',
  'list_recent_generations',
  'present_generation',
  'create_topup_link',
] as const;

function source(path: string): string {
  assert.equal(existsSync(path), true, `${path} should exist`);
  return readFileSync(path, 'utf8');
}

test('localized guides expose current metadata, OAuth, and the copyable production endpoint', () => {
  for (const [locale, path] of Object.entries(DOCS)) {
    const markdown = source(path);
    assert.match(markdown, /^title:\s*['"].+['"]$/m);
    assert.match(markdown, /^description:\s*['"].+['"]$/m);
    assert.match(markdown, /^date:\s*['"]2026-07-14['"]$/m);
    assert.match(markdown, /^updatedAt:\s*['"]2026-11-29['"]$/m);
    assert.match(markdown, /^authorId:\s*['"]maxvideoai['"]$/m);
    assert.match(markdown, /^slug:\s*['"]mcp['"]$/m);
    assert.match(markdown, /```text\s+https:\/\/api\.maxvideoai\.com\/mcp\s+```/);
    assert.match(markdown, /OAuth 2\.1/i);
    assert.match(markdown, /openid,email,profile/);
    assert.match(markdown, /ChatGPT/i);
    assert.match(markdown, /Claude/i);
    assert.match(markdown, /Codex/i);
    assert.match(markdown, /sign in to MaxVideoAI or create|connectez-vous à MaxVideoAI ou créez|inicia sesión en MaxVideoAI o crea/i);
    assert.match(markdown, /connecting is free|connexion.*gratuite|conectar.*gratis/i);
    assert.doesNotMatch(markdown, /localhost|staging[^\n]*\/mcp/i, `${locale} must not publish a non-production endpoint`);
  }
});

test('each guide starts with the same Reel request as its localized ChatGPT page', () => {
  for (const locale of ['en', 'fr', 'es'] as const) {
    const markdown = source(DOCS[locale]);
    const firstRequest = markdown.split(/\r?\n/).find(line => line.startsWith('> ') && line.includes(firstVideoRequest[locale]));
    assert.ok(firstRequest, locale);
    const path = { en: '/integrations', fr: '/fr/integrations', es: '/es/integraciones' }[locale];
    assert.ok(firstRequest.includes(`(${path}/chatgpt#first-video)`), locale);
  }
});

test('localized MCP guides link the published n8n template without expanding host support', () => {
  for (const path of Object.values(DOCS)) {
    const markdown = source(path);
    assert.match(markdown, /https:\/\/n8n\.io\/workflows\/19591-turn-creative-briefs-into-approved-maxvideoai-generations-with-human-review\//);
    assert.match(markdown, /2\.38\.7/);
    assert.match(markdown, /manual|manuelle/i);
    assert.match(markdown, /Cloud/);
    assert.match(markdown, /AI Agent/);
    assert.doesNotMatch(markdown, /No public template listing|Aucun workflow publié|Sin plantilla publicada/i);
  }
});

test('all fourteen model-visible tools and their safety boundaries are documented in every locale', () => {
  for (const path of Object.values(DOCS)) {
    const markdown = source(path);
    for (const tool of TOOLS) assert.match(markdown, new RegExp('`' + tool + '`'));
    assert.match(markdown, /tools\/list/);
    assert.match(markdown, /estimate|estimation|estimación/i);
    assert.match(markdown, /quote|devis|cotización|precio exacto/i);
    assert.match(markdown, /explicit|explicite|explícita/i);
    assert.match(markdown, /idempotent/i);
    assert.match(markdown, /recover|récupér|recuper/i);
    assert.match(markdown, /refund|rembours|reembols/i);
    assert.match(markdown, /inline|intégr|integr/i);
    assert.match(markdown, /fallback|repli|alternativ/i);
    assert.match(markdown, /up to eight|jusqu[’']à huit|hasta ocho/i);
    assert.match(markdown, /public URL|URL publique|URL pública/i);
    assert.match(markdown, /Computer Use/i);
  }
});

test('references cover image, video, audio, account ownership, and the precise LAS boundary', () => {
  const patterns = {
    en: [/images?, video, and audio/i, /MaxVideoAI library/i, /assetId/i],
    fr: [/références image, vidéo et audio/i, /bibliothèque MaxVideoAI/i, /assetId/i],
    es: [/referencias de imagen, vídeo y audio/i, /biblioteca MaxVideoAI/i, /assetId/i],
  } as const;
  for (const locale of Object.keys(DOCS) as Array<keyof typeof DOCS>) {
    const markdown = source(DOCS[locale]);
    for (const pattern of patterns[locale]) assert.match(markdown, pattern);
    assert.match(markdown, /Seedance 2\.5/i);
    assert.match(markdown, /ModelArk/i);
    assert.match(markdown, /BytePlus LAS/i);
    assert.match(markdown, /text-to-video|texte vers vidéo|texto a vídeo/i);
    assert.match(markdown, /image-to-video|image vers vidéo|imagen a vídeo/i);
    assert.match(markdown, /extension|extensi[oó]n/i);
    assert.match(markdown, /HTTPS/i);
  }
});

test('credits, top-up, fresh quote, and gallery continuity are unambiguous', () => {
  const expectations = {
    en: [/same MaxVideoAI credit balance as the website/i, /pay-as-you-go/i, /previous quote is no longer valid/i, /same private MaxVideoAI account library/i],
    fr: [/même solde de crédits MaxVideoAI que le site/i, /pay-as-you-go/i, /ancien devis n’est plus valide/i, /même bibliothèque privée MaxVideoAI/i],
    es: [/mismo saldo de créditos MaxVideoAI que el sitio/i, /pay-as-you-go/i, /cotización anterior ya no es válida/i, /misma biblioteca privada MaxVideoAI/i],
  } as const;
  for (const locale of Object.keys(DOCS) as Array<keyof typeof DOCS>) {
    const markdown = source(DOCS[locale]);
    for (const pattern of expectations[locale]) assert.match(markdown, pattern);
    assert.match(markdown, /create_topup_link/);
    assert.match(markdown, /get_account_status/);
    assert.match(markdown, /prepare_generation/);
  }
});

test('the introductory credit is optional, account-checked, and never presented as wallet money', () => {
  for (const path of Object.values(DOCS)) {
    const markdown = source(path);
    assert.match(markdown, /Seedance 2 Mini/i);
    assert.match(markdown, /eligible|éligible|elegible/i);
    assert.match(markdown, /verified|vérifié|verificada/i);
    assert.match(markdown, /get_account_status/);
    assert.match(markdown, /one-time|unique|único/i);
    assert.match(markdown, /not reusable wallet money|pas de l’argent réutilisable|no dinero reutilizable/i);
    assert.match(markdown, /audio/i);
  }
});

test('privacy, revocation, callback recovery, and reachable errors stay documented', () => {
  for (const [locale, path] of Object.entries(DOCS)) {
    const markdown = source(path);
    assert.match(markdown, /\/account\/connections/);
    assert.match(markdown, /127\.0\.0\.1/);
    assert.match(markdown, /private, no-store/);
    assert.match(markdown, /HTTP 401 \/ JSON-RPC -32001/);
    assert.match(markdown, /WWW-Authenticate/);
    assert.match(markdown, /resource_metadata/);
    assert.match(markdown, /INTERNAL_ERROR/);
    assert.match(markdown, /correlationId/);
    assert.match(markdown, /prompt/i);
    assert.match(markdown, /token/i);
    assert.match(markdown, locale === 'fr' ? /paiement/i : locale === 'es' ? /pago/i : /payment/i);
  }
});

test('docs routes remain owned by the shared publication gate and technical schema', () => {
  const page = source('frontend/app/(localized)/[locale]/(marketing)/docs/[slug]/page.tsx');
  const index = source('frontend/app/(localized)/[locale]/(marketing)/docs/_lib/docs-index-data.ts');
  assert.match(page, /filterDocsEntriesForStaticParams/);
  assert.match(page, /resolveDocsEntryPublication/);
  assert.match(page, /robots:\s*entryPublication\.robots/);
  assert.match(page, /if \(!entryPublication\.renderable\)/);
  assert.match(page, /buildDocsTechArticleJsonLd/);
  assert.match(index, /getMcpPublicationState/);
  assert.match(index, /renderable:\s*publication\.renderPublicPage/);
  assert.match(index, /discoverable:\s*publication\.indexable/);
});

test('guides link the published plugin and distinguish Codex task access from CLI setup', () => {
  for (const [locale, path] of Object.entries(DOCS)) {
    const markdown = source(path);
    const intro = markdown.slice(markdown.indexOf('\n---\n', 4) + 5, markdown.indexOf('](#other-clients)'));
    assert.ok(intro.includes('https://chatgpt.com/plugins/plugin_asdk_app_6af7c45d28c48191982cf5be6eb7e058'));
    assert.ok(intro.includes('Sources → Use plugins'));
    const codexGuide = locale === 'es' ? '/es/integraciones/codex' : locale === 'fr' ? '/fr/integrations/codex' : '/integrations/codex';
    assert.ok(intro.includes('](' + codexGuide + ')'));
    assert.ok(intro.includes('](/billing)'));
    assert.doesNotMatch(markdown, /No public directory listing is claimed|Aucune présence dans le répertoire public n’est revendiquée|No se afirma que exista una ficha pública/i);
    assert.doesNotMatch(markdown, /(?:[$€£]\s*\d|(?:USD|EUR|GBP)\s*\d)/);
    assert.doesNotMatch(markdown, /one[- ]click/i);
    assert.match(markdown, /not a general-purpose REST API|n’est pas une API REST généraliste|No es una API REST de uso general/i);
    assert.match(markdown, /API (?:keys?|key)|clé API|claves API/i);
  }
});
