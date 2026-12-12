import { NextResponse, type NextRequest } from 'next/server';
import { authorizeCronRequest } from '@/server/vercel-cron';
import { runSandAiPoll } from '@/server/sand-ai-poll';

export const runtime = 'nodejs';
export const maxDuration = 300;

export async function GET(request: NextRequest) {
  const authorization = authorizeCronRequest(request.headers, {
    cronSecret: process.env.CRON_SECRET?.trim() ?? '',
    deploymentId: process.env.VERCEL_DEPLOYMENT_ID,
    localTokens: [],
    overrideHeaderName: 'x-sand-ai-poll-token',
    vercelEnv: process.env.VERCEL,
  });
  if (!authorization.ok) return NextResponse.json({ ok: false, error: 'UNAUTHORIZED' }, { status: 401 });
  const result = await runSandAiPoll();
  return NextResponse.json(result);
}
