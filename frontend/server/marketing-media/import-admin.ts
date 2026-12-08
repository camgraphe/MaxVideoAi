import type { QueryExecutor } from '@/lib/db';
import { MarketingMediaError } from './snapshot';

/** Recheck administrator permissions inside the same transaction that writes the publication. */
export async function assertMarketingImportAdmin(db: QueryExecutor, actorId: string, lock = false,
  error: Error = new MarketingMediaError('An administrator is required for this import.', 403)) {
  if (lock) await db.query('LOCK TABLE user_roles IN SHARE MODE');
  const admins = await db.query<{ user_id: string }>("SELECT user_id FROM user_roles WHERE role='admin'");
  if (admins.length) {
    if (!admins.some(admin => admin.user_id === actorId)) throw error;
  } else {
    if (lock) await db.query('LOCK TABLE app_admins IN SHARE MODE');
    if ((await db.query('SELECT user_id FROM app_admins WHERE user_id=$1', [actorId])).length !== 1) throw error;
  }
}
