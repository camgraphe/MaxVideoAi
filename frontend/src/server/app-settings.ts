import { query } from '@/lib/db';
import { unstable_cache } from 'next/cache';
import { EMPTY_THEME_TOKENS, normalizeThemeTokens, type ThemeTokensSetting } from '@/lib/theme-tokens';

const DEFAULT_SERVICE_NOTICE = {
  enabled: false,
  message: '',
};

type ServiceNoticeRow = {
  value: {
    enabled?: boolean;
    message?: string;
  } | null;
};

export type ServiceNoticeSetting = {
  enabled: boolean;
  message: string;
};

const SERVICE_NOTICE_KEY = 'service_notice';
const THEME_TOKENS_KEY = 'theme_tokens';

export type AdminServiceNotice = ServiceNoticeSetting & { revision: string | null };
const noticeRevision = `to_char(updated_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`;

/** Only expose to admins. Public readers use the published projection below. */
export async function getAdminServiceNotice(): Promise<AdminServiceNotice> {
  const [row] = await query<ServiceNoticeRow & { revision: string }>(
    `SELECT value, ${noticeRevision} AS revision FROM app_settings WHERE key = $1 LIMIT 1`,
    [SERVICE_NOTICE_KEY]
  );
  const message = typeof row?.value?.message === 'string' ? row.value.message.trim() : '';
  return { enabled: row?.value?.enabled === true && !!message, message, revision: row?.revision ?? null };
}

export async function getServiceNoticeSetting(): Promise<ServiceNoticeSetting> {
  if (!process.env.DATABASE_URL) return DEFAULT_SERVICE_NOTICE;
  try {
    const { enabled, message } = await getAdminServiceNotice();
    return enabled ? { enabled, message } : DEFAULT_SERVICE_NOTICE;
  } catch (error) {
    console.error('[service-notice] failed to load settings', error);
    return DEFAULT_SERVICE_NOTICE;
  }
}

export async function setServiceNoticeSetting(
  setting: ServiceNoticeSetting,
  adminUserId?: string | null,
  expectedRevision?: string | null
): Promise<AdminServiceNotice | null> {
  if (!process.env.DATABASE_URL) throw new Error('Database unavailable');
  const message = setting.message.trim();
  const payload = { enabled: setting.enabled && !!message, message };
  const values = [SERVICE_NOTICE_KEY, JSON.stringify(payload), adminUserId ?? null];
  // null means the editor saw no row. A stale editor must not overwrite a newer publication.
  const [row] = typeof expectedRevision === 'string'
    ? await query<{revision: string}>(`
      UPDATE app_settings SET value = $2::jsonb, updated_at = clock_timestamp(), updated_by = $3
      WHERE key = $1 AND ${noticeRevision} = $4
      RETURNING ${noticeRevision} AS revision`, [...values, expectedRevision])
    : await query<{revision: string}>(`
      INSERT INTO app_settings (key, value, updated_at, updated_by)
      VALUES ($1, $2::jsonb, clock_timestamp(), $3)
      ON CONFLICT (key) DO ${expectedRevision === null ? 'NOTHING'
        : 'UPDATE SET value = EXCLUDED.value, updated_at = clock_timestamp(), updated_by = EXCLUDED.updated_by'}
      RETURNING ${noticeRevision} AS revision`, values);
  return row ? { ...payload, revision: row.revision } : null;
}

export async function getThemeTokensSetting(): Promise<ThemeTokensSetting> {
  if (!process.env.DATABASE_URL) {
    return EMPTY_THEME_TOKENS;
  }
  try {
    const rows = await query<{ value: unknown }>('SELECT value FROM app_settings WHERE key = $1 LIMIT 1', [
      THEME_TOKENS_KEY,
    ]);
    if (!rows.length || !rows[0].value) {
      return EMPTY_THEME_TOKENS;
    }
    return normalizeThemeTokens(rows[0].value);
  } catch (error) {
    console.error('[theme-tokens] failed to load settings', error);
    return EMPTY_THEME_TOKENS;
  }
}

const THEME_TOKENS_CACHE_KEY = 'theme-tokens';
const THEME_TOKENS_REVALIDATE_SECONDS = 300;

export const getThemeTokensSettingCached = unstable_cache(getThemeTokensSetting, [THEME_TOKENS_CACHE_KEY], {
  revalidate: THEME_TOKENS_REVALIDATE_SECONDS,
});

export async function setThemeTokensSetting(
  setting: ThemeTokensSetting,
  adminUserId?: string | null
): Promise<void> {
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL not configured; cannot update theme tokens');
  }
  const payload = normalizeThemeTokens(setting);
  await query(
    `
      INSERT INTO app_settings (key, value, updated_at, updated_by)
      VALUES ($1, $2::jsonb, NOW(), $3)
      ON CONFLICT (key)
      DO UPDATE SET value = EXCLUDED.value, updated_at = NOW(), updated_by = EXCLUDED.updated_by
    `,
    [THEME_TOKENS_KEY, JSON.stringify(payload), adminUserId ?? null]
  );
}
