import { authorizeCronRequest } from '@/server/vercel-cron';
import { runCreatorVerificationBatch } from '@/server/creator-rewards/verification';
import { maintainCreatorYouTubeConsents } from '@/server/creator-rewards/youtube-oauth';
import { maintainCreatorYouTubeEvidence } from '@/server/creator-rewards/youtube-purge';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 120;

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  if (
    !secret ||
    !authorizeCronRequest(request.headers, {
      cronSecret: secret,
      vercelEnv: process.env.VERCEL,
      deploymentId: process.env.VERCEL_DEPLOYMENT_ID,
    }).ok
  )
    return new Response(null, {
      status: 401,
      headers: { 'Cache-Control': 'no-store' },
    });
  const [verification] = await Promise.all([
    runCreatorVerificationBatch(),
    maintainCreatorYouTubeConsents(),
    maintainCreatorYouTubeEvidence(),
  ]);
  return Response.json(verification, {
    headers: { 'Cache-Control': 'no-store' },
  });
}
