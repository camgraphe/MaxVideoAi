import { NextResponse, type NextRequest } from 'next/server';
import { adminErrorToResponse, requireAdmin } from '@/server/admin';
import { searchCurationCandidatesPage } from '@/server/playlists/curation-candidates-page';
import { getExamplesHubPlaylistSlug } from '@/server/playlists/slugs';
import { CurationError } from '@/server/playlists/curation-store';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try { await requireAdmin(req); } catch (error) { return adminErrorToResponse(error); }
  const params = req.nextUrl.searchParams;
  const q = params.get('q')?.trim() ?? '';
  if (q.length > 200) return NextResponse.json({ ok:false, error:'Recherche trop longue.' }, { status:400 });
  try {
    const { items, total, nextCursor } = await searchCurationCandidatesPage({
      slug: getExamplesHubPlaylistSlug(), q, cursor:params.get('cursor'), limit:16,
    });
    return NextResponse.json({ ok:true, total, nextCursor, items:items.map(item => ({
      id:item.id, engineLabel:item.engineLabel ?? item.engineId,
      thumbUrl:item.thumbUrl, videoUrl:item.videoUrl, prompt:item.prompt.slice(0,120),
    })) }, { headers: { 'Cache-Control':'private, no-store' } });
  } catch (error) {
    return NextResponse.json({ ok:false, error:'Sélection de vidéos indisponible.' },
      { status:error instanceof CurationError ? error.status : 500 });
  }
}
