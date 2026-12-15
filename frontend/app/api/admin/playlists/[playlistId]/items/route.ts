import { insertLegacyPlacement } from '@/server/playlists/legacy-placement';
import { CurationError } from '@/server/playlists/curation-store';
import { NextRequest, NextResponse } from 'next/server';
import { REVIEWED_HAPPYWAN_EXAMPLE } from '@/lib/marketing-media';
import { isDatabaseConfigured } from '@/lib/db';
import { submitToIndexNow } from '@/lib/indexnow';
import { adminErrorToResponse, requireAdmin } from '@/server/admin';
import { revalidateMarketingPlaylist } from '@/server/marketing-media/revalidate';
import { appendPlaylistItem, removePlaylistItem, reorderPlaylistItems } from '@/server/playlists';

type RouteParams = {
  params: Promise<{
    playlistId: string;
  }>;
};

function parseJson<T>(value: unknown): T | null {
  if (!value || typeof value !== 'object') return null;
  return value as T;
}

export async function POST(req: NextRequest, props: RouteParams) {
  const params = await props.params;
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ ok: false, error: 'Database unavailable' }, { status: 503 });
  }

  try {
    await requireAdmin(req);
  } catch (error) {
    return adminErrorToResponse(error);
  }

  const playlistId = params.playlistId;
  if (!playlistId) {
    return NextResponse.json({ ok: false, error: 'Missing playlist id' }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    body = undefined;
  }
  const payload = parseJson<{ videoId?: string; placement?: string }>(body);
  const videoId = typeof payload?.videoId === 'string' ? payload.videoId.trim() : '';
  if (!videoId) {
    return NextResponse.json({ ok: false, error: 'Missing videoId' }, { status: 400 });
  }

  try {
    if (payload?.placement === 'first' || payload?.placement === 'last') {
      const result = await insertLegacyPlacement(playlistId, videoId, payload.placement);
      if (result.added) revalidateMarketingPlaylist(result.slug);
      return NextResponse.json({ ok: true, added: result.added });
    }
    const reviewedPlacement = payload?.placement === REVIEWED_HAPPYWAN_EXAMPLE.placement;
    const result = reviewedPlacement
      ? await appendPlaylistItem(playlistId, videoId, REVIEWED_HAPPYWAN_EXAMPLE.placement)
      : { slug: await appendPlaylistItem(playlistId, videoId), added: true };
    if (result.added) {
      revalidateMarketingPlaylist(result.slug);
      await submitToIndexNow('/examples');
    }
    return NextResponse.json({ ok: true, ...(reviewedPlacement ? { added: result.added } : {}) });
  } catch (error) {
    if (error instanceof CurationError) return NextResponse.json({ok:false,error:error.message},{status:error.status});
    console.error('[admin/playlists/:id/items] failed to append', error);
    return NextResponse.json({ ok: false, error: 'Server error' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest, props: RouteParams) {
  const params = await props.params;
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ ok: false, error: 'Database unavailable' }, { status: 503 });
  }

  try {
    await requireAdmin(req);
  } catch (error) {
    return adminErrorToResponse(error);
  }

  const playlistId = params.playlistId;
  if (!playlistId) {
    return NextResponse.json({ ok: false, error: 'Missing playlist id' }, { status: 400 });
  }

  const url = new URL(req.url);
  const queryVideoId = url.searchParams.get('videoId');

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    body = undefined;
  }
  const payload = parseJson<{ videoId?: string }>(body);
  const bodyVideoId = typeof payload?.videoId === 'string' ? payload.videoId.trim() : '';
  const videoId = (bodyVideoId || queryVideoId || '').trim();
  if (!videoId) {
    return NextResponse.json({ ok: false, error: 'Missing videoId' }, { status: 400 });
  }

  try {
    const slug = await removePlaylistItem(playlistId, videoId);
    revalidateMarketingPlaylist(slug);
    await submitToIndexNow('/examples');
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof CurationError) return NextResponse.json({ok:false,error:error.message},{status:error.status});
    console.error('[admin/playlists/:id/items] failed to remove', error);
    return NextResponse.json({ ok: false, error: 'Server error' }, { status: 500 });
  }
}

export async function PUT(req: NextRequest, props: RouteParams) {
  const params = await props.params;
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ ok: false, error: 'Database unavailable' }, { status: 503 });
  }

  try {
    await requireAdmin(req);
  } catch (error) {
    return adminErrorToResponse(error);
  }

  const playlistId = params.playlistId;
  if (!playlistId) {
    return NextResponse.json({ ok: false, error: 'Missing playlist id' }, { status: 400 });
  }

  let order: unknown;
  try {
    order = await req.json();
  } catch {
    order = undefined;
  }
  if (!Array.isArray(order)) {
    return NextResponse.json({ ok: false, error: 'Invalid payload' }, { status: 400 });
  }

  const normalized = order
    .map((entry) => (typeof entry === 'object' && entry ? entry : null))
    .filter(Boolean)
    .map((entry) => ({
      videoId: typeof (entry as { videoId?: string }).videoId === 'string' ? (entry as { videoId: string }).videoId : '',
      pinned: Boolean((entry as { pinned?: boolean }).pinned),
    }))
    .filter((entry) => entry.videoId.trim().length);

  if (!normalized.length) {
    return NextResponse.json({ ok: false, error: 'No valid items provided' }, { status: 400 });
  }

  try {
    const slug = await reorderPlaylistItems(playlistId, normalized);
    revalidateMarketingPlaylist(slug);
    await submitToIndexNow('/examples');
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof CurationError) return NextResponse.json({ok:false,error:error.message},{status:error.status});
    console.error('[admin/playlists/:id/items] failed to reorder', error);
    return NextResponse.json({ ok: false, error: 'Server error' }, { status: 500 });
  }
}
