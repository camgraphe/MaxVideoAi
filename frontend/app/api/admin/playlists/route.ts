import { NextRequest, NextResponse } from 'next/server';
import { isDatabaseConfigured } from '@/lib/db';
import { adminErrorToResponse, requireAdmin } from '@/server/admin';
import { createPlaylist, listPlaylists } from '@/server/playlists';
import { listPlacementTargets, loadPlaylistDestinations } from '@/server/playlists/destinations';

export async function GET(req: NextRequest) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ ok: false, error: 'Database unavailable' }, { status: 503 });
  }

  try {
    await requireAdmin(req);
  } catch (error) {
    return adminErrorToResponse(error);
  }

  try {
    if (new URL(req.url).searchParams.get('view') === 'targets') {
      return NextResponse.json({ ok: true, destinations: await listPlacementTargets() }, { headers: { 'Cache-Control': 'no-store' } });
    }
    const playlists = await listPlaylists();
    const destinations = await loadPlaylistDestinations(playlists);
    return NextResponse.json({ ok: true, playlists, destinations });
  } catch (error) {
    console.error('[admin/playlists] failed to list', error);
    return NextResponse.json({ ok: false, error: 'Server error' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ ok: false, error: 'Database unavailable' }, { status: 503 });
  }

  let adminId: string;
  try {
    adminId = await requireAdmin(req);
  } catch (error) {
    return adminErrorToResponse(error);
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    body = undefined;
  }

  if (!body || typeof body !== 'object') {
    return NextResponse.json({ ok: false, error: 'Invalid payload' }, { status: 400 });
  }

  const { slug, name, description, isPublic } = body as {
    slug?: string;
    name?: string;
    description?: string | null;
    isPublic?: boolean;
  };

  if (!slug || !name) {
    return NextResponse.json({ ok: false, error: 'Missing slug or name' }, { status: 400 });
  }

  try {
    const playlist = await createPlaylist({
      slug,
      name,
      description: description ?? null,
      isPublic,
      userId: adminId,
    });
    return NextResponse.json({ ok: true, playlist });
  } catch (error) {
    if ((error as { code?: string } | null)?.code === '23505') {
      return NextResponse.json({ ok: false, error: 'Cet identifiant existe déjà.' }, { status: 409 });
    }
    console.error('[admin/playlists] failed to create', error);
    return NextResponse.json({ ok: false, error: 'Server error' }, { status: 500 });
  }
}
