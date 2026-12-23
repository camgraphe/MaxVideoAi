import { createHash } from 'node:crypto';
import { ENV } from '@/lib/env';

/** A different purchase credential must never finalize a draft implicitly.
 * This non-secret binding lives only beside the internal enqueue receipt. */
export function klingPurchaseBinding(): string | null {
  return ENV.FAL_API_KEY
    ? createHash('sha256').update('kling-v4.5 / fal / ').update(ENV.FAL_API_KEY).digest('hex')
    : null;
}
