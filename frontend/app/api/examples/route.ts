import { isLocalPublicExamplesEnabled } from '@/server/local-public-examples';
import { NextRequest, NextResponse } from 'next/server';
import { isDatabaseConfigured } from '@/lib/db';
import { listExampleFamilyPage, listExamplesPage, type ExampleSort, type GalleryVideo } from '@/server/videos';
import { readHappyWanReviewFamilyPage } from '@/server/happywan-gallery-review';
import { resolveExampleCanonicalSlug } from '@/lib/examples-links';
import { listFalEngines } from '@/config/falEngines';
import { normalizeEngineId } from '@/lib/engine-alias';
import { buildExamplePosterProjection } from '@/lib/media-helpers';
import { buildSlugMap } from '@/lib/i18nSlugs';
import { localePathnames, type AppLocale } from '@/i18n/locales';
import { getExampleFamilyDescriptor, getExampleFamilyPrimaryModelSlug } from '@/lib/model-families';
import { quoteCurrentExamplePrices, type CurrentExamplePrice } from '@/server/current-example-price';
import { formatCurrentExamplePrice } from '@/lib/current-example-price-display';
import { galleryCaptionTitle } from '@/lib/public-watch-identities';
import { galleryWatchPath } from '@/lib/examples/gallery-watch-path';

export const dynamic = 'force-dynamic';

const CACHE_CONTROL_HEADER = 'no-store';
function parseSort(raw: string | null): ExampleSort {
  switch (raw) {
    case 'playlist':
      return 'playlist';
    case 'date-asc':
    case 'duration-asc':
    case 'duration-desc':
    case 'engine-asc':
      return raw;
    case 'date-desc':
    default:
      return 'date-desc';
  }
}

const ENGINE_META = (() => {
  const map = new Map<
    string,
    {
      id: string;
      label: string;
      brandId?: string;
      modelSlug?: string;
    }
  >();
  listFalEngines().forEach((entry) => {
    const identity = {
      id: entry.id,
      label: entry.engine.label,
      brandId: entry.engine.brandId ?? entry.brandId,
      modelSlug: entry.modelSlug,
    };
    const register = (key: string | null | undefined) => {
      if (!key) return;
      map.set(key.toLowerCase(), identity);
    };
    register(entry.id);
    register(entry.modelSlug);
    register(entry.defaultFalModelId);
    entry.modes.forEach((mode) => register(mode.falModelId));
  });
  return map;
})();

const ENGINE_LINK_ALIASES = (() => {
  const map = new Map<string, string>();
  const register = (key: string | null | undefined, alias: string) => {
    if (!key) return;
    const normalized = key.trim().toLowerCase();
    if (!normalized) return;
    map.set(normalized, alias);
  };
  listFalEngines().forEach((entry) => {
    register(entry.id, entry.id);
    register(entry.modelSlug, entry.id);
    register(entry.defaultFalModelId, entry.id);
    entry.modes.forEach((mode) => register(mode.falModelId, entry.id));
  });
  return map;
})();

const POSTER_PLACEHOLDERS: Record<string, string> = {
  '9:16': '/assets/frames/thumb-9x16.svg',
  '16:9': '/assets/frames/thumb-16x9.svg',
  '1:1': '/assets/frames/thumb-1x1.svg',
};

const MODEL_SLUG_MAP = buildSlugMap('models');

function resolveEngineLinkId(engineId: string | null | undefined): string | null {
  if (!engineId) return null;
  const normalized = normalizeEngineId(engineId) ?? engineId;
  const alias = ENGINE_LINK_ALIASES.get(normalized.trim().toLowerCase());
  if (alias) return alias;
  const fallback = ENGINE_LINK_ALIASES.get(engineId.trim().toLowerCase());
  if (fallback) return fallback;
  const key = normalized.trim().toLowerCase();
  return key || null;
}

function resolveFilterDescriptor(
  canonicalEngineId: string,
  engineMeta: { brandId?: string } | null
) {
  return getExampleFamilyDescriptor(canonicalEngineId, { brandId: engineMeta?.brandId }) ?? null;
}

function formatPromptExcerpt(prompt: string, maxWords = 22): string {
  const words = prompt.trim().split(/\s+/);
  if (words.length <= maxWords) return prompt.trim();
  return `${words.slice(0, maxWords).join(' ')}…`;
}

function getPlaceholderPoster(aspect?: string | null): string {
  if (!aspect) return POSTER_PLACEHOLDERS['16:9'];
  const normalized = aspect.trim();
  return POSTER_PLACEHOLDERS[normalized] ?? POSTER_PLACEHOLDERS['16:9'];
}

function buildModelHref(locale: AppLocale, slug: string): string {
  const prefix = localePathnames[locale] ? `/${localePathnames[locale]}` : '';
  const segment = MODEL_SLUG_MAP[locale] ?? MODEL_SLUG_MAP.en ?? 'models';
  return `${prefix}/${segment}/${slug}`.replace(/\/{2,}/g, '/');
}

function toExampleCard(video: GalleryVideo, locale: AppLocale, currentPrice?: CurrentExamplePrice) {
  const canonicalEngineId = resolveEngineLinkId(video.engineId);
  const engineKey = canonicalEngineId?.toLowerCase() ?? video.engineId?.toLowerCase() ?? '';
  const engineMeta = engineKey ? ENGINE_META.get(engineKey) ?? null : null;
  const descriptor = canonicalEngineId ? resolveFilterDescriptor(canonicalEngineId, engineMeta) : null;
  const priceLabel = formatCurrentExamplePrice(currentPrice, locale);
  const sourcePromptExcerpt = formatPromptExcerpt(video.promptExcerpt?.trim() || video.prompt?.trim() || '') || null;
  const promptDisplay = formatPromptExcerpt(video.promptExcerpt || video.prompt || 'MaxVideoAI render');
  const modelSlug = engineMeta?.modelSlug ?? (descriptor ? getExampleFamilyPrimaryModelSlug(descriptor.id) : null);
  const modelHref = modelSlug ? buildModelHref(locale, modelSlug) : null;
  return {
    id: video.id,
    href: video.previewReviewHref ?? galleryWatchPath(video.id),
    title: galleryCaptionTitle(video.id, sourcePromptExcerpt),
    engineLabel: (video.engineLabel || engineMeta?.label) ?? 'Engine',
    engineIconId: engineMeta?.id ?? canonicalEngineId ?? video.engineId ?? 'engine',
    engineBrandId: engineMeta?.brandId,
    priceLabel,
    prompt: promptDisplay,
    sourcePromptExcerpt,
    promptFull: video.prompt ?? null,
    aspectRatio: video.aspectRatio ?? null,
    durationSec: video.durationSec,
    outputWidth: video.outputWidth,
    outputHeight: video.outputHeight,
    hasAudio: video.hasAudio,
    ...buildExamplePosterProjection(video.thumbUrl, getPlaceholderPoster(video.aspectRatio ?? null)),
    videoUrl: video.videoUrl ?? null,
    previewVideoUrl: video.previewVideoUrl ?? null,
    ...(video.hoverPreviewVideoUrl ? { hoverPreviewVideoUrl: video.hoverPreviewVideoUrl } : {}),
    modelHref,
  };
}

export async function GET(req: NextRequest) {
  if (!isDatabaseConfigured() && !isLocalPublicExamplesEnabled()) {
    return NextResponse.json({ ok: false, error: 'Database unavailable' }, { status: 503 });
  }

  try {
    const url = new URL(req.url);
    const sort = parseSort(url.searchParams.get('sort'));
    const limit = Math.min(120, Math.max(1, Number(url.searchParams.get('limit') ?? '60')));
    const offset = Math.max(0, Number(url.searchParams.get('offset') ?? '0'));
    const engineFilterRaw = (url.searchParams.get('engine') ?? '').trim().toLowerCase();
    const canonicalEngineFilter = engineFilterRaw ? resolveExampleCanonicalSlug(engineFilterRaw) : null;
    const engineFilter = canonicalEngineFilter ?? engineFilterRaw;
    const localeParam = (url.searchParams.get('locale') ?? 'en') as AppLocale;
    const locale: AppLocale = localeParam === 'fr' || localeParam === 'es' ? localeParam : 'en';

    const review = await readHappyWanReviewFamilyPage(canonicalEngineFilter, sort, limit, offset);
    const page = review ?? (canonicalEngineFilter
      ? await listExampleFamilyPage(engineFilter, { sort, limit, offset })
      : await listExamplesPage({ sort, limit, offset, engineGroup: engineFilter || undefined }));
    const items = page.items;
    const prices = await quoteCurrentExamplePrices(items);
    const cards = items.map((video) => toExampleCard(video, locale, prices.get(video.id)));
    const response = NextResponse.json({
      ok: true,
      cards,
      total: page.total,
      limit: page.limit,
      offset: page.offset,
      hasMore: page.hasMore,
    });
    response.headers.set('Cache-Control', review ? 'private, no-store' : isLocalPublicExamplesEnabled() ? 'no-store' : CACHE_CONTROL_HEADER);
    return response;
  } catch (error) {
    console.error('[api/examples] failed', error);
    return NextResponse.json({ ok: false, error: 'Server error' }, { status: 500 });
  }
}
