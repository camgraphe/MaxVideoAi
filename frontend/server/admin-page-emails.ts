import { getUserIdentity } from '@/server/supabase-admin';
import { boundedRead } from './admin-overview-read';

// Emails are optional on interactive pages. Preserve the account links when Auth is slow.
export async function adminPageEmails(
  ids: (string | null)[],
  resolve = getUserIdentity,
  timeoutMs = 3500,
): Promise<Map<string, string>> {
  const emails = new Map<string, string>();
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return emails;
  const unique = Array.from(new Set(ids.filter((id): id is string => Boolean(id))));
  if (!unique.length) return emails;
  await boundedRead(async signal => {
    let index = 0;
    async function worker() {
      while (!signal.aborted && index < unique.length) {
        const id = unique[index++];
        const identity = await resolve(id).catch(() => null);
        if (!signal.aborted && identity?.email) emails.set(id, identity.email);
      }
    }
    await Promise.all(Array.from({ length: Math.min(10, unique.length) }, worker));
  }, timeoutMs);
  return emails;
}
