import { directoryMetadata, orderAccounts, readDirectoryOptions } from '@/lib/admin/directory';
import { NextRequest, NextResponse } from 'next/server';
import { ADMIN_EXCLUDED_USER_IDS, resolveExcludeAdminParam } from '@/lib/admin/exclusions';
import { resolveAdminRegistrationWindow, resolveRegistrationStatus } from '@/lib/admin/registration-reporting';
import { isUserAdmin, requireAdmin } from '@/server/admin';
import {
  filterRegistrationDirectory,
  readAdminRegistrations,
  readRegistrationProfiles,
  registrationProfileState,
  selectAdminRegistrations,
  summarizeAdminRegistrations,
  summarizeRegistrationVolume,
} from '@/server/admin-registrations';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  try {
    await requireAdmin(req);
  } catch (response) {
    if (response instanceof Response) return response;
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json({
      ok: false,
      error: 'SERVICE_ROLE_NOT_CONFIGURED',
      message: 'Supabase service role key is required to list accounts.',
    });
  }

  const params = req.nextUrl.searchParams;
  const window = resolveAdminRegistrationWindow(params);
  if (!window) {
    return NextResponse.json({ ok: false, message: 'Invalid registration period.' }, { status: 400 });
  }

  const search = (params.get('search') ?? '').trim().toLowerCase();
  const status = resolveRegistrationStatus(params.get('status'));
  const excludeInternal = resolveExcludeAdminParam(params.get('excludeAdmin') ?? undefined);
  const page = positiveInteger(params.get('page'), 1);
  const perPage = Math.min(200, positiveInteger(params.get('perPage'), 25));

  const registrations = await readAdminRegistrations();
  if (!registrations) {
    return NextResponse.json({ ok: false, message: 'Registration data is temporarily unavailable.' }, { status: 503 });
  }

  const accounts = selectAdminRegistrations(registrations, window, excludeInternal ? ADMIN_EXCLUDED_USER_IDS : []);
  const profiles = await readRegistrationProfiles(accounts);
  const profileFilterUnavailable = profiles === null && (status === 'profile-synced' || status === 'confirmed-without-profile');
  const matches = profileFilterUnavailable ? [] : filterRegistrationDirectory(accounts, profiles, status, search);
  const {sort,ascending}=readDirectoryOptions(params);
  const compact=params.get('view')==='directory';
  const offset = (page - 1) * perPage;
  const users = await Promise.all(orderAccounts(matches,sort,ascending).slice(offset, offset + perPage).map(async (user) => ({
    id: user.id,
    email: user.email ?? null,
    createdAt: user.created_at,
    confirmedAt: user.confirmed_at ?? null,
    profileState: registrationProfileState(user.id, profiles),
    lastSignInAt: user.last_sign_in_at ?? null,
    ...(compact ? directoryMetadata(user) : {appMetadata:user.app_metadata??null,userMetadata:user.user_metadata??null}),
    factors: user.factors?.length ?? 0,
    isAdmin: await isUserAdmin(user.id),
  })));

  return NextResponse.json({
    ok: true,
    users,
    registration: {
      window,
      summary: summarizeAdminRegistrations(accounts, profiles),
      volume: window.period === 'all' ? summarizeRegistrationVolume(accounts, window.to) : null,
      profileFilterUnavailable,
    },
    pagination: {
      page,
      perPage,
      returned: users.length,
      nextPage: offset + perPage < matches.length ? page + 1 : null,
      totalMatches: profileFilterUnavailable ? null : matches.length,
    },
  }, { headers: { 'Cache-Control': 'private, no-store' } });
}

function positiveInteger(value: string | null, fallback: number) {
  const number = Number(value);
  return Number.isSafeInteger(number) && number > 0 ? number : fallback;
}
