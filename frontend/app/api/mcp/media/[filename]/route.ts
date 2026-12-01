import { deliverMcpMediaLink } from '@/server/mcp/media-link-delivery';

export const runtime = 'nodejs';
export const GET = deliver;
export const HEAD = deliver;

function deliver(request: Request) {
  return deliverMcpMediaLink(request);
}
