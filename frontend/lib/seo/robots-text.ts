import { CANONICAL_PRODUCTION_ORIGIN } from '../siteOrigin';
import { buildTrainingPublicRules } from './training-crawl-policy';

export type RobotsSurface = 'public' | 'protocol';

const PUBLIC_ASSET_RULES = [
  'Allow: /_next/static/',
  'Allow: /_next/image/',
  'Allow: /assets/',
  'Allow: /hero/',
  'Allow: /favicon.ico',
  'Allow: /api/legal/cookies/version',
];

const PRIVATE_PATH_RULES = [
  'Disallow: /api/',
  'Disallow: /oauth',
  'Disallow: /account',
  'Disallow: /uploads',
  'Disallow: /library',
  'Disallow: /media-library',
  'Disallow: /workspace',
  'Disallow: /docs/private',
  'Disallow: /admin',
  'Disallow: /app',
  'Disallow: /generate',
  'Disallow: /dashboard',
  'Disallow: /jobs',
  'Disallow: /billing',
  'Disallow: /settings',
  'Disallow: /connect',
  'Disallow: /fr/app',
  'Disallow: /fr/generate',
  'Disallow: /fr/dashboard',
  'Disallow: /fr/jobs',
  'Disallow: /fr/billing',
  'Disallow: /fr/settings',
  'Disallow: /fr/connect',
  'Disallow: /es/app',
  'Disallow: /es/generate',
  'Disallow: /es/dashboard',
  'Disallow: /es/jobs',
  'Disallow: /es/billing',
  'Disallow: /es/settings',
  'Disallow: /es/connect',
  'Disallow: /draft',
  'Disallow: /test',
  'Disallow: /private/',
];

const PUBLIC_SITEMAP_PATHS = [
  '/sitemap.xml',
  '/sitemap-en.xml',
  '/sitemap-fr.xml',
  '/sitemap-es.xml',
  '/sitemap-models.xml',
  '/sitemap-video-pages.xml',
  '/sitemap-video.xml',
];

function group(agents: string[], rules: string[]) {
  return [...agents.map((agent) => `User-agent: ${agent}`), ...rules].join('\n');
}

export function buildRobotsText(surface: RobotsSurface, watchCanonicals: readonly string[] = []): string {
  if (surface === 'protocol') {
    return '# MaxVideoAI protocol host\n\nUser-agent: *\nDisallow: /\n';
  }

  const blocks = [
    '# robots.txt - MaxVideoAI public site',
    [
      '# Approved training access is limited to qualified public pages, sitemaps and rendering resources.',
      group(['GPTBot', 'ClaudeBot', 'anthropic-ai', 'Claude-Web', 'CCBot', 'Bytespider', 'cohere-ai'], [
        ...buildTrainingPublicRules(undefined, watchCanonicals),
        // A Sitemap declaration advertises a file but does not grant access under Disallow: /.
        ...PUBLIC_SITEMAP_PATHS.map(path => `Allow: ${path}$`),
        ...PRIVATE_PATH_RULES,
        'Disallow: /auth',
        'Disallow: /login',
        'Disallow: /s/',
        'Disallow: /v/',
        'Disallow: /video/',
        'Disallow: /mcp/reference-upload',
        'Disallow: /fr/mcp/reference-upload',
        'Disallow: /es/mcp/reference-upload',
        'Disallow: /fr/docs/private',
        'Disallow: /es/docs/private',
      ]),
    ].join('\n'),
    [
      '# AI search and user-requested retrieval may read public marketing and documentation.',
      group(
        ['OAI-SearchBot', 'ChatGPT-User', 'PerplexityBot', 'Perplexity-User', 'Claude-User', 'Claude-SearchBot'],
        ['Allow: /', ...PUBLIC_ASSET_RULES, ...PRIVATE_PATH_RULES],
      ),
    ].join('\n'),
    [
      '# Ads landing-page validation is separate from AI search and answer retrieval.',
      group(['OAI-AdsBot'], ['Allow: /', ...PUBLIC_ASSET_RULES, ...PRIVATE_PATH_RULES]),
    ].join('\n'),
    [
      '# Deliberate public-content tradeoff: Google-Extended controls both Gemini grounding and future model training.',
      '# It is allowed for acquisition/GEO visibility, while every private path remains disallowed.',
      group(['Google-Extended'], ['Allow: /', ...PUBLIC_ASSET_RULES, ...PRIVATE_PATH_RULES]),
    ].join('\n'),
    [
      'User-agent: *',
      '# Assets required for rendering public pages.',
      ...PUBLIC_ASSET_RULES,
      '',
      '# Sensitive, authenticated, protocol, upload, and private-documentation areas.',
      ...PRIVATE_PATH_RULES,
    ].join('\n'),
    ['# Sitemaps', ...PUBLIC_SITEMAP_PATHS.map(path => `Sitemap: ${CANONICAL_PRODUCTION_ORIGIN}${path}`)].join('\n'),
  ];

  return `${blocks.join('\n\n')}\n`;
}
