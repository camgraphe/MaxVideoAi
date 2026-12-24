const path = require('path');
const modelRegistry = require('./config/model-registry.json');
const { directory: socialPreviewDirectory } = require('./config/social-preview-images.json');
const { buildModelRegistryRedirects } = require('./config/model-registry-redirects.cjs');
const isPreviewDeployment = process.env.VERCEL_ENV === 'preview';
const repoRoot = path.join(__dirname, '..');
const MARKETING_CDN_CACHE_HEADERS = [
  {
    key: 'Cache-Control',
    value: 'public, max-age=0, must-revalidate',
  },
  {
    key: 'Vercel-CDN-Cache-Control',
    value: 'max-age=300, stale-while-revalidate=60',
  },
];
const MARKETING_CDN_CACHE_PATHS = [
  '/',
  '/fr',
  '/es',
  '/fr/tarifs',
  '/es/precios',
  '/fr/modeles/:path*',
  '/es/modelos/:path*',
  '/pricing',
  '/models/:path*',
  '/academy/:lesson([a-z0-9-]+)?',
  '/fr/academy/:lesson([a-z0-9-]+)?',
  '/es/academy/:lesson([a-z0-9-]+)?',
];
const CONTENT_GLOBS = [
  '../content/en/blog/**/*',
  '../content/fr/blog/**/*',
  '../content/es/blog/**/*',
  '../content/docs/**/*',
  '../content/fr/docs/**/*',
  '../content/es/docs/**/*',
  '../content/models/**/*',
  '../content/comparisons/**/*',
];
const SITEMAP_RUNTIME_GLOBS = [
  // Ensure sitemap generation can read Next build manifests inside the deployed function bundle.
  'frontend/.next/server/app-paths-manifest.json',
  'frontend/.next/app-path-routes-manifest.json',
  'frontend/.next/routes-manifest.json',
  // Some deploys use `frontend` as the project root.
  '.next/server/app-paths-manifest.json',
  '.next/app-path-routes-manifest.json',
  '.next/routes-manifest.json',
];
const FFPROBE_NON_RUNTIME_BINARIES = [
  'node_modules/.pnpm/ffprobe-static@*/node_modules/ffprobe-static/bin/darwin/**/*',
  'node_modules/.pnpm/ffprobe-static@*/node_modules/ffprobe-static/bin/win32/**/*',
  'node_modules/.pnpm/ffprobe-static@*/node_modules/ffprobe-static/bin/linux/ia32/**/*',
  'frontend/node_modules/ffprobe-static/bin/darwin/**/*',
  'frontend/node_modules/ffprobe-static/bin/win32/**/*',
  'frontend/node_modules/ffprobe-static/bin/linux/ia32/**/*',
];
const FFPROBE_ALL_BINARIES = [
  'node_modules/.pnpm/ffprobe-static@*/node_modules/ffprobe-static/**/*',
  'frontend/node_modules/ffprobe-static/**/*',
];
const SHARP_NON_RUNTIME_BINARIES = [
  'node_modules/.pnpm/@img+sharp-darwin*/**',
  'node_modules/.pnpm/@img+sharp-win32*/**',
  'node_modules/.pnpm/@img+sharp-wasm32*/**',
  'node_modules/.pnpm/@img+sharp-linux-arm@*/**',
  'node_modules/.pnpm/@img+sharp-linux-s390x*/**',
  'node_modules/.pnpm/@img+sharp-linuxmusl*/**',
  'node_modules/.pnpm/@img+sharp-libvips-darwin*/**',
  'node_modules/.pnpm/@img+sharp-libvips-win32*/**',
  'node_modules/.pnpm/@img+sharp-libvips-linux-arm@*/**',
  'node_modules/.pnpm/@img+sharp-libvips-linux-s390x*/**',
  'node_modules/.pnpm/@img+sharp-libvips-linuxmusl*/**',
  'node_modules/.pnpm/sharp@*/node_modules/@img/sharp-darwin*/**',
  'node_modules/.pnpm/sharp@*/node_modules/@img/sharp-win32*/**',
  'node_modules/.pnpm/sharp@*/node_modules/@img/sharp-wasm32*/**',
  'node_modules/.pnpm/sharp@*/node_modules/@img/sharp-linux-arm/**',
  'node_modules/.pnpm/sharp@*/node_modules/@img/sharp-linux-s390x*/**',
  'node_modules/.pnpm/sharp@*/node_modules/@img/sharp-linuxmusl*/**',
  'node_modules/.pnpm/sharp@*/node_modules/@img/sharp-libvips-darwin*/**',
  'node_modules/.pnpm/sharp@*/node_modules/@img/sharp-libvips-win32*/**',
  'node_modules/.pnpm/sharp@*/node_modules/@img/sharp-libvips-linux-arm/**',
  'node_modules/.pnpm/sharp@*/node_modules/@img/sharp-libvips-linux-s390x*/**',
  'node_modules/.pnpm/sharp@*/node_modules/@img/sharp-libvips-linuxmusl*/**',
];
const SHARP_ALL_BINARIES = [
  'node_modules/.pnpm/@img+sharp*/**',
  'node_modules/.pnpm/sharp@*/node_modules/@img/**/*',
  'frontend/node_modules/sharp/**/*',
];

const withNextIntl = require('next-intl/plugin')('./i18n/request.ts');
const imageOptimizer = require('./config/image-optimizer.json');

/** @type {import('next').NextConfig} */
// A full cinema build drops the classic homepage stylesheet. Bind the two
// server choices to that build so a runtime override cannot load unstyled HTML.
const fullCinema = process.env.NODE_ENV === 'production' &&
  process.env.MAXVIDEOAI_HOME_HERO === 'v3' && process.env.MAXVIDEOAI_HOME_SECTIONS === 'v3';

const nextConfig = {
  env: {
    ...(fullCinema ? { MAXVIDEOAI_HOME_HERO: 'v3', MAXVIDEOAI_HOME_SECTIONS: 'v3' } : {}),
    NEXT_PUBLIC_SONIOX_DICTATION: process.env.SONIOX_API_KEY?.trim() ? '1' : '0',
  },
  reactStrictMode: true,
  // Keep loopback auth redirects on the browser's cookie origin in local dev.
  // Production retains Next.js URL normalization and its public routing policy.
  skipMiddlewareUrlNormalize: process.env.NODE_ENV === 'development',
  compress: true,
  trailingSlash: false,
  transpilePackages: ['@maxvideoai/pricing'],
  webpack(config, { dev, nextRuntime }) {
    // The Node compiler runs once per build in its own worker. Persisting its
    // large module graph adds a serialization peak on the 8 GB build machine.
    // Keep the normal incremental caches for development, Edge and the client.
    if (!dev && nextRuntime === 'nodejs' && config.cache?.type === 'filesystem') {
      config.cache = { type: 'memory' };
    }
    return config;
  },
  experimental: {
    // next-intl's Webpack hook disables Next's automatic build worker.
    // Keep compilation in a worker as a build-memory mitigation.
    webpackBuildWorker: true,
    webpackMemoryOptimizations: true,
  },
  images: {
    deviceSizes: imageOptimizer.deviceSizes,
    imageSizes: imageOptimizer.imageSizes,
    qualities: imageOptimizer.qualities,
    minimumCacheTTL: 604800,
    localPatterns: [
      { pathname: '/assets/**' },
      { pathname: '/academy-media/*/poster.webp', search: '' },
      { pathname: '/academy-media/*/reference.png', search: '' },
      { pathname: '/brand/**' },
      { pathname: '/examples/**' },
      { pathname: '/hero/**' },
      { pathname: '/icons/**' },
      { pathname: '/images/**' },
      { pathname: '/media/mcp/**' },
      { pathname: '/og/**' },
      { pathname: '/assets/tools/character-builder-workspace.png', search: '?hero=1' },
    ],
    remotePatterns: [
      { protocol: 'https', hostname: 'videohub-uploads-us.s3.amazonaws.com' },
      { protocol: 'https', hostname: 'media.maxvideoai.com' },
      { protocol: 'https', hostname: '*.s3.amazonaws.com' },
      { protocol: 'https', hostname: '*.supabase.co' },
      { protocol: 'https', hostname: 'upload.wikimedia.org' },
      { protocol: 'https', hostname: '*.fal.media' },
      { protocol: 'https', hostname: 'fal.media' },
      { protocol: 'https', hostname: '**.volces.com', pathname: '/seedream-5-0/**' },
    ],
  },
  modularizeImports: {
    'lucide-react': {
      transform: 'lucide-react/dist/esm/icons/{{member}}',
    },
  },
  serverExternalPackages: ['@ffmpeg-installer/ffmpeg', 'ffprobe-static'],
  outputFileTracingExcludes: {
    '*': ['.next/cache/**/*', 'tsconfig.tsbuildinfo', ...FFPROBE_NON_RUNTIME_BINARIES, ...SHARP_NON_RUNTIME_BINARIES],
    '/api/tools/upscale': [...FFPROBE_ALL_BINARIES, ...SHARP_ALL_BINARIES],
    '/api/tools/upscale/image': [...FFPROBE_ALL_BINARIES, ...SHARP_NON_RUNTIME_BINARIES],
    '/api/tools/upscale/video': [...FFPROBE_NON_RUNTIME_BINARIES, ...SHARP_ALL_BINARIES],
  },
  outputFileTracingRoot: repoRoot,
  outputFileTracingIncludes: {
    '/api/prompt-assistance': ['./public/assets/tools/atelier-v1/high-tide-*.webp'],
    '/api/cron/prompt-assistance': ['./public/assets/tools/atelier-v1/high-tide-*.webp'],
    '*': [...CONTENT_GLOBS, ...SITEMAP_RUNTIME_GLOBS],
  },
  async redirects() {
    // Old embeds can still request these paths directly. Use temporary redirects so the next refresh can move them.
    const legacySocialImages = {
      '/og/brand-2026-09-25.png': 'brand.jpg',
      '/og/price-before.png': 'brand.jpg',
      '/og-default.jpg': 'brand.jpg',
      '/assets/branding/og-image.png': 'brand.jpg',
    };
    for (const page of ['home', 'models', 'pricing', 'compare']) {
      legacySocialImages[`/og/${page}-hub.png`] = `en/${page}.jpg`;
      legacySocialImages[`/og/${page}-2026-09-25.png`] = `en/${page}.jpg`;
    }
    return [
      ...Object.entries(legacySocialImages).map(([source, image]) => ({
        source, destination: `${socialPreviewDirectory}/${image}`, permanent: false,
      })),
      {
        source: '/pricing-calculator',
        destination: '/pricing',
        permanent: true,
      },
      {
        source: '/calculator',
        destination: '/pricing',
        permanent: true,
      },
      {
        source: '/refund-policy',
        destination: '/return-policy',
        permanent: true,
      },
      {
        source: '/fr/pricing-calculator',
        destination: '/fr/tarifs',
        statusCode: 301,
      },
      {
        source: '/es/pricing-calculator',
        destination: '/es/precios',
        statusCode: 301,
      },
      {
        source: '/fr/simulateur-prix',
        destination: '/fr/tarifs',
        statusCode: 301,
      },
      {
        source: '/es/calculadora-precio',
        destination: '/es/precios',
        statusCode: 301,
      },
      {
        source: '/docs/getting-started',
        destination: '/docs/get-started',
        permanent: true,
      },
      ...buildModelRegistryRedirects(modelRegistry),
      {
        source: '/examples/ltx-2-fast',
        destination: '/examples/ltx',
        permanent: true,
      },
      {
        source: '/ai-video-engines/best-for/vertical-shorts',
        destination: '/ai-video-engines/best-for/ugc-ads',
        permanent: true,
      },
      {
        source: '/fr/comparatif/best-for/vertical-shorts',
        destination: '/fr/comparatif/best-for/ugc-ads',
        permanent: true,
      },
      {
        source: '/es/comparativa/best-for/vertical-shorts',
        destination: '/es/comparativa/best-for/ugc-ads',
        permanent: true,
      },
      {
        source: '/fr/galerie/ltx-2-fast',
        destination: '/fr/galerie/ltx',
        permanent: true,
      },
      {
        source: '/es/galeria/ltx-2-fast',
        destination: '/es/galeria/ltx',
        permanent: true,
      },
      {
        source: '/examples/ltx-2',
        destination: '/examples/ltx',
        permanent: true,
      },
      {
        source: '/examples/ltx-2-3',
        destination: '/examples/ltx',
        permanent: true,
      },
      {
        source: '/examples/ltx-2-3-pro',
        destination: '/examples/ltx',
        permanent: true,
      },
      {
        source: '/examples/ltx-2-3-fast',
        destination: '/examples/ltx',
        permanent: true,
      },
      {
        source: '/fr/galerie/ltx-2',
        destination: '/fr/galerie/ltx',
        permanent: true,
      },
      {
        source: '/fr/galerie/ltx-2-3',
        destination: '/fr/galerie/ltx',
        permanent: true,
      },
      {
        source: '/fr/galerie/ltx-2-3-pro',
        destination: '/fr/galerie/ltx',
        permanent: true,
      },
      {
        source: '/fr/galerie/ltx-2-3-fast',
        destination: '/fr/galerie/ltx',
        permanent: true,
      },
      {
        source: '/es/galeria/ltx-2',
        destination: '/es/galeria/ltx',
        permanent: true,
      },
      {
        source: '/es/galeria/ltx-2-3',
        destination: '/es/galeria/ltx',
        permanent: true,
      },
      {
        source: '/es/galeria/ltx-2-3-pro',
        destination: '/es/galeria/ltx',
        permanent: true,
      },
      {
        source: '/es/galeria/ltx-2-3-fast',
        destination: '/es/galeria/ltx',
        permanent: true,
      },
      {
        source: '/storyboard-sora-pro',
        destination: 'https://maxvideoai.com/blog/sora-2-sequenced-prompts',
        permanent: true,
        has: [
          {
            type: 'host',
            value: 'blog.maxvideoai.com',
          },
        ],
      },
      {
        source: '/blog/storyboard-sora-pro',
        destination: '/blog/sora-2-sequenced-prompts',
        permanent: true,
      },
      {
        source: '/fr/sitemap-video.xml',
        destination: '/sitemap-video.xml',
        permanent: true,
      },
      {
        source: '/fr/sitemap-video-pages.xml',
        destination: '/sitemap-video-pages.xml',
        permanent: true,
      },
      {
        source: '/es/sitemap-video.xml',
        destination: '/sitemap-video.xml',
        permanent: true,
      },
      {
        source: '/es/sitemap-video-pages.xml',
        destination: '/sitemap-video-pages.xml',
        permanent: true,
      },
      {
        source: '/chains/:path*',
        destination: '/workflows',
        permanent: true,
      },
      {
        source: '/clip/:path*',
        destination: '/examples',
        permanent: true,
      },
      {
        source: '/modeles/:path*',
        destination: '/fr/modeles/:path*',
        permanent: true,
      },
      {
        source: '/modelos/:path*',
        destination: '/es/modelos/:path*',
        permanent: true,
      },
      {
        source: '/blog/express-case-study',
        destination: '/blog/compare-ai-video-engines',
        permanent: true,
      },
      {
        source: '/blog/veo-v2-arrives',
        destination: '/blog/veo-3-updates',
        permanent: true,
      },
      {
        source: '/privacy',
        destination: '/legal/privacy',
        permanent: true,
      },
      {
        source: '/terms',
        destination: '/legal/terms',
        permanent: true,
      },
      {
        source: '/legal/privacy/',
        destination: '/legal/privacy',
        permanent: true,
      },
      {
        source: '/legal/terms/',
        destination: '/legal/terms',
        permanent: true,
      },
      {
        source: '/en',
        destination: '/',
        permanent: true,
      },
      {
        source: '/en/:path*',
        destination: '/:path*',
        permanent: true,
      },
    ];
  },
  async headers() {
    const rules = [];

    // This namespace contains verified SHA-256 filenames only. Mutable authored
    // sources and all other public assets retain their existing cache policy.
    rules.push({
      source: '/hero/prepared/:asset([a-f0-9]{64}\\.webp)',
      headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
    });

    MARKETING_CDN_CACHE_PATHS.forEach((source) => {
      // The platform needs this policy in route configuration for dynamic pages.
      // These matches control configured cache headers, not reuse of warmed public HTML.
      // Middleware retains per-request robots tags, redirects and logout cookie clearing.
      rules.push({
        source,
        missing: [
          { type: 'cookie', key: 'mv_logout_intent', value: '1' },
          { type: 'header', key: 'authorization' },
        ],
        headers: MARKETING_CDN_CACHE_HEADERS,
      });
    });
    // Always ensure robots.txt is not cached so changes propagate immediately
    rules.push({
      source: '/robots.txt',
      headers: [
        {
          key: 'Cache-Control',
          value: 'no-store, must-revalidate',
        },
      ],
    });

    // Ensure login variants stay out of the index regardless of query params
    rules.push({
      source: '/login',
      headers: [
        {
          key: 'X-Robots-Tag',
          value: 'noindex, nofollow',
        },
      ],
    });

    // OAuth consent is account-scoped and must never become a public search result.
    rules.push({
      source: '/oauth/consent',
      headers: [
        {
          key: 'X-Robots-Tag',
          value: 'noindex, nofollow',
        },
        {
          key: 'Cache-Control',
          value: 'private, no-store, max-age=0',
        },
      ],
    });

    // Reference upload links are private, short-lived account handoffs.
    rules.push({
      source: '/mcp/reference-upload/:path*',
      headers: [
        {
          key: 'X-Robots-Tag',
          value: 'noindex, nofollow',
        },
        {
          key: 'Cache-Control',
          value: 'private, no-store, max-age=0',
        },
        {
          key: 'Referrer-Policy',
          value: 'no-referrer',
        },
        {
          key: 'Content-Security-Policy',
          value: "default-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'; object-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'",
        },
      ],
    });

    // In preview deployments, block indexing site-wide
    if (isPreviewDeployment) {
      rules.push({
        source: '/:path*',
        headers: [
          {
            key: 'X-Robots-Tag',
            value: 'noindex, nofollow',
          },
        ],
      });
    }

    return rules;
  },
};

module.exports = withNextIntl(nextConfig);
