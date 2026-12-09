import { NextRequest, NextResponse } from 'next/server';
import { runFalPoll } from '@/server/fal-poll';
import { authorizeCronRequest } from '@/server/vercel-cron';

export const runtime = 'nodejs';
export const maxDuration = 300;

// Overlapping invocations on the same instance share temporary disk.
let deliveryRunning = false;

export async function GET(req: NextRequest) {
  const auth = authorizeCronRequest(req.headers, {
    cronSecret: process.env.CRON_SECRET,
    deploymentId: process.env.VERCEL_DEPLOYMENT_ID,
    localTokens: [process.env.FAL_POLL_TOKEN],
    overrideHeaderName: 'x-fal-poll-token',
    vercelEnv: process.env.VERCEL,
  });
  if (!auth.ok || auth.mode === 'vercel-fallback') {
    return NextResponse.json({ ok: false, error: 'UNAUTHORIZED' }, { status: 401 });
  }
  if (deliveryRunning) return NextResponse.json({ ok: true, checked: 0, updates: 0 });

  deliveryRunning = true;
  try {
    return await runFalPoll({}, { privateDeliveryOnly: true });
  } catch {
    console.error('[cron-fal-private-video] delivery poll failed');
    return NextResponse.json({ ok: false, error: 'DELIVERY_POLL_FAILED' }, { status: 500 });
  } finally {
    deliveryRunning = false;
  }
}
