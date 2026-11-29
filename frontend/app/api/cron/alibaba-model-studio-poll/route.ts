import { NextResponse } from 'next/server';
import { runAlibabaModelStudioPoll } from '@/server/alibaba-model-studio-poll';
import { enabledWanPollProviders } from '@/server/video-providers/wan-transports';
import { reconcileVideoRouterCosts } from '@/server/video-providers/videorouter/settlement';
import { reconcileFalBackedWalletStops } from '@/server/video-providers/videorouter/fal-backed-wallet-stop';
import { reconcileWanReferenceHandoffs } from '@/server/wan-reference-recovery';
import { reconcileWanPilotWalletStops } from '@/server/wan-pilot-refunds';
import { authorizeCronRequest } from '@/server/vercel-cron';

export const runtime = 'nodejs';

const CRON_SECRET = (process.env.CRON_SECRET ?? '').trim();
const POLL_TOKEN = (process.env.ALIBABA_MODEL_STUDIO_POLL_TOKEN ?? '').trim();

function unauthorized(reason: string, req: Request) {
  console.warn('[cron-alibaba-model-studio-poll] unauthorized', {
    reason,
    headers: {
      cron: req.headers.get('x-vercel-cron') || null,
      ua: req.headers.get('user-agent') || null,
      deployment: req.headers.get('x-vercel-deployment-id') || null,
      source: req.headers.get('x-vercel-source') || null,
    },
  });
  return NextResponse.json({ ok: false, error: 'UNAUTHORIZED' }, { status: 401 });
}

async function triggerPoll(req: Request) {
  const auth = authorizeCronRequest(req.headers, {
    cronSecret: CRON_SECRET,
    deploymentId: process.env.VERCEL_DEPLOYMENT_ID,
    localTokens: [POLL_TOKEN],
    overrideHeaderName: 'x-alibaba-model-studio-poll-token',
    vercelEnv: process.env.VERCEL,
  });
  if (!auth.ok) return unauthorized(auth.reason, req);

  // Financial recovery runs independently of media polling, including after new purchases have been switched off.
  const falBackedRecovery = reconcileFalBackedWalletStops().then(result => {
    if (result.errors) console.warn('[video-purchase] refund reconciliation incomplete', result);
  }).catch(() => console.warn('[video-purchase] refund reconciliation unavailable'));
  const referenceRecovery = reconcileWanReferenceHandoffs().then(result => {
    if (result.errors) console.warn('[wan-purchase] reference recovery projection pending', result);
  }).catch(() => console.warn('[wan-purchase] reference recovery projection unavailable'));
  const recovery = reconcileWanPilotWalletStops().then(result => {
    if (result.errors) console.warn('[wan-purchase] refund reconciliation incomplete', result);
  }).catch(() => console.warn('[wan-purchase] refund reconciliation unavailable'));
  try {
    const additional = enabledWanPollProviders().filter(provider => provider !== 'alibaba_model_studio');
    if (!additional.length) return await runAlibabaModelStudioPoll();
    const results = await Promise.all(['alibaba_model_studio' as const, ...additional].map(async provider => {
      const response = await runAlibabaModelStudioPoll({ provider });
      return [provider === 'alibaba_model_studio' ? 'alibaba' : provider, await response.json()];
    }));
    if (additional.includes('videorouter')) {
      const costs = await reconcileVideoRouterCosts().catch(() => ({ checked: 0, errors: 1 }));
      if (costs.errors) console.warn('[wan-purchase] VideoRouter cost reconciliation pending', costs);
    }
    return NextResponse.json(Object.fromEntries(results));
  } catch (error) {
    console.error('[cron-alibaba-model-studio-poll] failed to run poll', error);
    return NextResponse.json({ ok: false, error: 'Failed to run direct video poll' }, { status: 500 });
  } finally {
    await Promise.all([recovery, falBackedRecovery, referenceRecovery]);
  }
}

export async function GET(req: Request) {
  return triggerPoll(req);
}

export async function POST(req: Request) {
  return triggerPoll(req);
}
