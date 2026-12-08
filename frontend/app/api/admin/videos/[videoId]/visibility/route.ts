import { promoteMarketingVideo } from '@/server/marketing-media/copy';
import { revalidateMarketingPublication } from '@/server/marketing-media/revalidate';
import { marketingMediaEnabled } from '@/server/marketing-media/store';
import { updateMarketingVisibility } from '@/server/marketing-media/manage';
import { MarketingMediaError } from '@/server/marketing-media/snapshot';
import { NextRequest, NextResponse } from 'next/server';
import { isDatabaseConfigured, query } from '@/lib/db';
import { requireAdmin, adminErrorToResponse } from '@/server/admin';
import { HAPPYWAN_ENGINE_IDS } from '@/lib/happywan';
import { EDITORIAL_OWNED_MEDIA_PREFIX } from '@/lib/media-read-access';

// Match the existing preparation route's budget for verified storage copies.
export const maxDuration = 240;

const protectedSourceValues = [`/${EDITORIAL_OWNED_MEDIA_PREFIX}/`, [...HAPPYWAN_ENGINE_IDS]];

function requiresMarketingCopy(pathIndex: number) {
  return `(position($${pathIndex} in COALESCE(video_url, '')) > 0
    OR (COALESCE(visibility, '') = 'private' AND COALESCE(engine_id, '') = ANY($${pathIndex + 1}::text[])))`;
}

async function prepareOwnedPublication(videoId: string, adminId: string) {
  if (!marketingMediaEnabled()) return;
  const sources = await query(
    `SELECT 1 FROM app_jobs
     WHERE job_id = $1 AND user_id = $4 AND status = 'completed' AND COALESCE(hidden, FALSE) = FALSE
       AND ${requiresMarketingCopy(2)}
       AND NOT EXISTS (
         SELECT 1 FROM marketing_media m WHERE m.video_id = app_jobs.job_id AND m.state = 'ready'
       )`,
    [videoId, ...protectedSourceValues, adminId]
  );
  if (sources.length) {
    await promoteMarketingVideo({ videoId, actorId: adminId, permissionConfirmed: false });
  }
}

type RouteParams = {
  params: Promise<{
    videoId: string;
  }>;
};

type VisibilityUpdateRow = {
  job_id: string;
  visibility: string | null;
  indexable: boolean | null;
};

export async function POST(req: NextRequest, props: RouteParams) {
  const params = await props.params;
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ ok: false, error: 'Database unavailable' }, { status: 503 });
  }

  const videoId = params.videoId;
  if (!videoId) {
    return NextResponse.json({ ok: false, error: 'Missing video id' }, { status: 400 });
  }

  let adminId: string;
  try {
    adminId = await requireAdmin(req);
  } catch (error) {
    return adminErrorToResponse(error);
  }

  let payload: { visibility?: string; indexable?: boolean } = {};
  try {
    payload = await req.json().catch(() => ({}));
  } catch {
    payload = {};
  }

  const updates: string[] = [];
  const values: unknown[] = [];

  const nextVisibility = payload.visibility === 'public' || payload.visibility === 'private' ? payload.visibility : null;
  const nextIndexable = typeof payload.indexable === 'boolean' ? payload.indexable : null;

  if (nextVisibility) {
    updates.push(`visibility = $${updates.length + 1}`);
    values.push(nextVisibility);
    if (nextVisibility === 'private') {
      updates.push(`indexable = FALSE`);
    }
  }

  if (nextVisibility !== 'private' && typeof nextIndexable === 'boolean') {
    updates.push(`indexable = $${updates.length + 1}`);
    values.push(nextIndexable);
  }

  if (updates.length === 0) {
    return NextResponse.json({ ok: false, error: 'No updates provided' }, { status: 400 });
  }

  try {
    if (nextVisibility === 'public' && nextIndexable === true) {
      await prepareOwnedPublication(videoId, adminId);
    }
    const marketing = await updateMarketingVisibility(videoId, { visibility: nextVisibility, indexable: nextIndexable });
    if (marketing) await revalidateMarketingPublication(videoId);
    if (marketing) return NextResponse.json({ ok: true, video: { id: marketing.job_id, visibility: marketing.visibility, indexable: marketing.indexable } });
    values.push(videoId);
    const idParam = values.length;
    const publishing = nextVisibility === 'public' || nextIndexable === true;
    let publicationGuard = '';
    if (publishing) {
      values.push(...protectedSourceValues);
      publicationGuard = `AND NOT ${requiresMarketingCopy(idParam + 1)}`;
    }
    const rows = await query<VisibilityUpdateRow>(
      `
        UPDATE app_jobs
        SET ${updates.join(', ')}, updated_at = NOW()
        WHERE job_id = $${idParam} ${publicationGuard}
        RETURNING job_id, visibility, indexable
      `,
      values
    );
    const updated = rows[0];
    if (!updated) {
      if (publishing && (await query('SELECT 1 FROM app_jobs WHERE job_id = $1', [videoId])).length) {
        return NextResponse.json({ ok: false, error: 'Publish an approved copy through Marketing Media.' }, { status: 409 });
      }
      return NextResponse.json({ ok: false, error: 'Video not found' }, { status: 404 });
    }
    return NextResponse.json({
      ok: true,
      video: {
        id: updated.job_id,
        visibility: updated.visibility === 'private' ? 'private' : 'public',
        indexable: Boolean(updated.indexable ?? true),
      },
    });
  } catch (error) {
    if (error instanceof MarketingMediaError) return NextResponse.json({ ok: false, error: error.message }, { status: error.status });
    console.error('[admin/videos/:id/visibility] failed', error);
    return NextResponse.json({ ok: false, error: 'Server error' }, { status: 500 });
  }
}
