import { after } from 'next/server';
import { deliverWanReference } from '@/server/video-providers/videorouter/wan-reference-delivery';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export function GET(request: Request) { return deliverWanReference(request, { afterResponse: after }); }
export function HEAD(request: Request) { return deliverWanReference(request, { afterResponse: after }); }
