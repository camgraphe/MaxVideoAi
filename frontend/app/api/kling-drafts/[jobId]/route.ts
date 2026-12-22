import { NextResponse, type NextRequest } from 'next/server';
import { resolveGenerateUserId } from '@/app/api/generate/_lib/auth-idempotency';
import { draftErrorResponse } from '@/server/kling-v45/source';
import { quoteKlingDraft } from '@/server/kling-v45/workflow';

export const runtime = 'nodejs';
const headers = { 'Cache-Control': 'private, no-store', Vary: 'Authorization, Cookie' };

export async function GET(req: NextRequest, { params }: { params: Promise<{ jobId: string }> }) {
  const userId = await resolveGenerateUserId(req);
  if (!userId) return NextResponse.json({ ok: false, error: 'AUTH_REQUIRED' }, { status: 401, headers });
  try {
    const { jobId } = await params;
    return NextResponse.json(await quoteKlingDraft({ userId, draftJobId: jobId }), { headers });
  } catch (error) {
    const { body, status } = draftErrorResponse(error);
    return NextResponse.json(body, { status, headers });
  }
}
