import { revalidateMarketingPublication } from '@/server/marketing-media/revalidate';
import { refreshMarketingThumbnail } from '@/server/marketing-media/thumbnail';
import { MarketingMediaError } from '@/server/marketing-media/snapshot';
import { NextRequest, NextResponse } from 'next/server';
import { isDatabaseConfigured, query } from '@/lib/db';
import { ensureBillingSchema } from '@/lib/schema';
import { normalizeMediaUrl } from '@/lib/media';
import { requireAdmin, adminErrorToResponse } from '@/server/admin';
import { logAdminAction } from '@/server/admin-audit';
import { upsertLegacyJobOutputs } from '@/server/media-library';
import { ensureJobThumbnail } from '@/server/thumbnails';
import { resolveModerationMediaReadUrl } from '@/server/admin-moderation-media';

type RouteParams = {
  params: Promise<{
    videoId: string;
  }>;
};

type ThumbnailRow = {
  visibility: string | null;
  job_id: string;
  user_id: string | null;
  surface: string | null;
  video_url: string | null;
  audio_url: string | null;
  preview_video_url: string | null;
  aspect_ratio: string | null;
  thumb_url: string | null;
  render_ids: unknown;
  duration_sec: number | null;
  status: string | null;
};

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest, props: RouteParams) {
  const params = await props.params;
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ ok: false, error: 'Database unavailable' }, { status: 503 });
  }

  const videoId = typeof params.videoId === 'string' ? params.videoId.trim() : '';
  if (!videoId) {
    return NextResponse.json({ ok: false, error: 'Missing video id' }, { status: 400 });
  }

  let adminId: string;
  try {
    adminId = await requireAdmin(req);
  } catch (error) {
    return adminErrorToResponse(error);
  }

  let payload: { seekSec?: number } = {};
  try {
    payload = await req.json().catch(() => ({}));
  } catch {
    payload = {};
  }

  const seekSec = typeof payload.seekSec === 'number' && Number.isFinite(payload.seekSec) ? Math.max(0, payload.seekSec) : 0;

  try {
    const marketingThumb = await refreshMarketingThumbnail(videoId, seekSec);
    if (marketingThumb) await revalidateMarketingPublication(videoId);
    if (marketingThumb) return NextResponse.json({ ok: true, thumbUrl: marketingThumb, seekSec });
    await ensureBillingSchema();
    const rows = await query<ThumbnailRow>(
      `SELECT job_id, user_id, surface, video_url, audio_url,
              to_jsonb(app_jobs)->>'preview_video_url' AS preview_video_url,
              aspect_ratio, thumb_url, render_ids, duration_sec, status, visibility
         FROM app_jobs
        WHERE job_id = $1
        LIMIT 1`,
      [videoId]
    );

    const job = rows[0];
    if (!job) {
      return NextResponse.json({ ok: false, error: 'Video not found' }, { status: 404 });
    }
    if (!job.video_url) {
      return NextResponse.json({ ok: false, error: 'Video has no media URL' }, { status: 400 });
    }

    const nextThumbUrl = await ensureJobThumbnail({
      privateOutput: job.visibility === 'private',
      jobId: job.job_id,
      userId: job.user_id ?? undefined,
      videoUrl: job.video_url,
      aspectRatio: job.aspect_ratio ?? undefined,
      existingThumbUrl: job.thumb_url ?? undefined,
      force: true,
      seekSec,
    });

    if (!nextThumbUrl) {
      return NextResponse.json({ ok: false, error: 'Thumbnail capture failed' }, { status: 500 });
    }

    const normalizedThumbUrl = normalizeMediaUrl(nextThumbUrl) ?? nextThumbUrl;
    const displayedThumbUrl = await resolveModerationMediaReadUrl(normalizedThumbUrl, job.user_id);
    if (!displayedThumbUrl) {
      return NextResponse.json({ ok: false, error: 'Thumbnail read access unavailable' }, { status: 503 });
    }

    await query(
      `UPDATE app_jobs
          SET thumb_url = $2,
              preview_frame = $2,
              updated_at = NOW()
        WHERE job_id = $1`,
      [videoId, normalizedThumbUrl]
    );

    await upsertLegacyJobOutputs({
      job_id: job.job_id,
      user_id: job.user_id,
      surface: job.surface,
      video_url: job.video_url,
      audio_url: job.audio_url,
      thumb_url: normalizedThumbUrl,
      preview_frame: normalizedThumbUrl,
      preview_video_url: job.preview_video_url,
      render_ids: job.render_ids,
      duration_sec: job.duration_sec,
      status: job.status,
    });

    await query(
      `UPDATE media_assets
          SET thumb_url = $2,
              metadata = COALESCE(metadata, '{}'::jsonb) || jsonb_build_object('thumbUrl', $2::text),
              updated_at = NOW()
        WHERE source_job_id = $1
          AND kind = 'video'
          AND deleted_at IS NULL`,
      [videoId, normalizedThumbUrl]
    );

    await logAdminAction({
      adminId,
      targetUserId: job.user_id,
      action: 'video_thumbnail_update',
      route: `/api/admin/videos/${videoId}/thumbnail`,
      metadata: {
        videoId,
        seekSec,
        thumbUrl: normalizedThumbUrl,
      },
    });

    return NextResponse.json(
      { ok: true, thumbUrl: displayedThumbUrl, seekSec },
      { headers: { 'Cache-Control': 'private, no-store' } }
    );
  } catch (error) {
    if (error instanceof MarketingMediaError) return NextResponse.json({ ok: false, error: error.message }, { status: error.status });
    console.error('[admin/videos/:id/thumbnail] failed', error);
    return NextResponse.json({ ok: false, error: 'Server error' }, { status: 500 });
  }
}
