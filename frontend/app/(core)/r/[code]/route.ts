import type { NextRequest } from 'next/server';
import { creatorRedirectRequest } from '@/server/creator-rewards/http';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export async function GET(req: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  return creatorRedirectRequest(req, (await params).code);
}
export const HEAD = GET;
