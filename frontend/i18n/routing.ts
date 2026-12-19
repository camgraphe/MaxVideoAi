import { defineRouting } from 'next-intl/routing';
import { defaultLocale, locales } from '@/i18n/locales';

export const routing = defineRouting({
  locales,
  defaultLocale,
  localePrefix: 'as-needed',
  localeCookie: false,
  pathnames: {
    '/': '/',
    '/models': {
      en: '/models',
      fr: '/modeles',
      es: '/modelos',
    },
    '/models/[slug]': {
      en: '/models/[slug]',
      fr: '/modeles/[slug]',
      es: '/modelos/[slug]',
    },
    '/models/video': {
      en: '/models/video',
      fr: '/modeles/video',
      es: '/modelos/video',
    },
    '/models/image': {
      en: '/models/image',
      fr: '/modeles/image',
      es: '/modelos/image',
    },
    '/pricing': {
      en: '/pricing',
      fr: '/tarifs',
      es: '/precios',
    },
    '/pay-as-you-go-ai-video-generator': {
      en: '/pay-as-you-go-ai-video-generator',
      fr: '/pay-as-you-go-ai-video-generator',
      es: '/pay-as-you-go-ai-video-generator',
    },
    '/higgsfield-alternative': {
      en: '/higgsfield-alternative',
      fr: '/higgsfield-alternative',
      es: '/higgsfield-alternative',
    },
    '/openart-alternative': {
      en: '/openart-alternative',
      fr: '/openart-alternative',
      es: '/openart-alternative',
    },
    '/tools': {
      en: '/tools',
      fr: '/outils',
      es: '/herramientas',
    },
    '/tools/subtitles': {
      en: '/tools/subtitles',
      fr: '/outils/subtitles',
      es: '/herramientas/subtitles',
    },
    '/tools/lip-sync': {
      en: '/tools/lip-sync',
      fr: '/outils/lip-sync',
      es: '/herramientas/lip-sync',
    },
    '/tools/product-photo-editor': {
      en: '/tools/product-photo-editor',
      fr: '/outils/product-photo-editor',
      es: '/herramientas/product-photo-editor',
    },
    '/tools/product-video-editor': {
      en: '/tools/product-video-editor',
      fr: '/outils/product-video-editor',
      es: '/herramientas/product-video-editor',
    },
    '/tools/motion-transfer': {
      en: '/tools/motion-transfer',
      fr: '/outils/motion-transfer',
      es: '/herramientas/motion-transfer',
    },
    '/tools/video-focus-fix': {
      en: '/tools/video-focus-fix',
      fr: '/outils/corriger-flou-video',
      es: '/herramientas/corregir-desenfoque-video',
    },
    '/tools/angle': {
      en: '/tools/angle',
      fr: '/outils/angle',
      es: '/herramientas/angle',
    },
    '/tools/upscale': {
      en: '/tools/upscale',
      fr: '/outils/upscale',
      es: '/herramientas/upscale',
    },
    '/tools/background-removal': {
      en: '/tools/background-removal',
      fr: '/outils/background-removal',
      es: '/herramientas/background-removal',
    },
    '/tools/character-builder': {
      en: '/tools/character-builder',
      fr: '/outils/character-builder',
      es: '/herramientas/character-builder',
    },
    '/examples': {
      en: '/examples',
      fr: '/galerie',
      es: '/galeria',
    },
    '/examples/[model]': {
      en: '/examples/[model]',
      fr: '/galerie/[model]',
      es: '/galeria/[model]',
    },
    '/ai-video-engines': {
      en: '/ai-video-engines',
      fr: '/comparatif',
      es: '/comparativa',
    },
    '/ai-video-engines/[slug]': {
      en: '/ai-video-engines/[slug]',
      fr: '/comparatif/[slug]',
      es: '/comparativa/[slug]',
    },
    '/ai-video-engines/best-for': {
      en: '/ai-video-engines/best-for',
      fr: '/comparatif/best-for',
      es: '/comparativa/best-for',
    },
    '/ai-video-engines/best-for/[usecase]': {
      en: '/ai-video-engines/best-for/[usecase]',
      fr: '/comparatif/best-for/[usecase]',
      es: '/comparativa/best-for/[usecase]',
    },
    '/blog': {
      en: '/blog',
      fr: '/blog',
      es: '/blog',
    },
    '/blog/[slug]': {
      en: '/blog/[slug]',
      fr: '/blog/[slug]',
      es: '/blog/[slug]',
    },
    '/benchmarks': {
      en: '/benchmarks',
      fr: '/benchmarks',
      es: '/benchmarks',
    },
    '/about': {
      en: '/about',
      fr: '/a-propos',
      es: '/acerca-de',
    },
    '/editorial-standards': {
      en: '/editorial-standards',
      fr: '/normes-editoriales',
      es: '/estandares-editoriales',
    },
    '/status': {
      en: '/status',
      fr: '/statut',
      es: '/estado',
    },
    '/company': {
      en: '/company',
      fr: '/entreprise',
      es: '/empresa',
    },
    '/legal/terms': {
      en: '/legal/terms',
      fr: '/legal/terms',
      es: '/legal/terms',
    },
    '/legal/privacy': {
      en: '/legal/privacy',
      fr: '/legal/privacy',
      es: '/legal/privacy',
    },
    '/legal/acceptable-use': {
      en: '/legal/acceptable-use',
      fr: '/legal/acceptable-use',
      es: '/legal/acceptable-use',
    },
    '/legal/cookies': {
      en: '/legal/cookies',
      fr: '/legal/cookies',
      es: '/legal/cookies',
    },
    '/legal/mentions': {
      en: '/legal/mentions',
      fr: '/legal/mentions',
      es: '/legal/mentions',
    },
    '/legal/takedown': {
      en: '/legal/takedown',
      fr: '/legal/takedown',
      es: '/legal/takedown',
    },
    '/legal/subprocessors': {
      en: '/legal/subprocessors',
      fr: '/legal/subprocessors',
      es: '/legal/subprocessors',
    },
    '/legal/cookies-list': {
      en: '/legal/cookies-list',
      fr: '/legal/cookies-list',
      es: '/legal/cookies-list',
    },
    '/academy': { en: '/academy', fr: '/academy', es: '/academy' },
    '/academy/[slug]': { en: '/academy/[slug]', fr: '/academy/[slug]', es: '/academy/[slug]' },
    '/docs': {
      en: '/docs',
      fr: '/docs',
      es: '/docs',
    },
    '/docs/[slug]': {
      en: '/docs/[slug]',
      fr: '/docs/[slug]',
      es: '/docs/[slug]',
    },
    '/ai-video-prompt-generator': { en: '/ai-video-prompt-generator', fr: '/ai-video-prompt-generator', es: '/ai-video-prompt-generator' },
    '/studio': { en: '/studio', fr: '/studio', es: '/studio' },
    '/mcp': {
      en: '/mcp',
      fr: '/mcp',
      es: '/mcp',
    },
    '/integrations/claude': {
      en: '/integrations/claude',
      fr: '/integrations/claude',
      es: '/integraciones/claude',
    },
    '/integrations/chatgpt': {
      en: '/integrations/chatgpt',
      fr: '/integrations/chatgpt',
      es: '/integraciones/chatgpt',
    },
    '/integrations/codex': {
      en: '/integrations/codex',
      fr: '/integrations/codex',
      es: '/integraciones/codex',
    },
    '/integrations/openclaw': {
      en: '/integrations/openclaw',
      fr: '/integrations/openclaw',
      es: '/integraciones/openclaw',
    },
    '/integrations/glama': {
      en: '/integrations/glama',
      fr: '/integrations/glama',
      es: '/integraciones/glama',
    },
    '/integrations/n8n': {
      en: '/integrations/n8n',
      fr: '/integrations/n8n',
      es: '/integraciones/n8n',
    },
  },
});
