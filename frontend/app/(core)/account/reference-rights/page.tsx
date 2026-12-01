import { redirect } from 'next/navigation';
import { ReferenceRightsForm } from '@/components/legal/ReferenceRightsForm';
import { resolveLocale } from '@/lib/i18n/server';
import { referenceRightsCopy, REFERENCE_RIGHTS_PATH } from '@/lib/reference-rights';
import { getRouteAuthContext } from '@/lib/supabase-ssr';
import { hasReferenceRights } from '@/server/reference-rights';
import { referenceAccountBinding } from '@/server/agent-api/reference-rights';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Reference rights · MaxVideoAI', robots: { index: false, follow: false } };

export default async function ReferenceRightsPage({ searchParams }: { searchParams: Promise<{ account?: string }> }) {
  const { account } = await searchParams;
  const { userId } = await getRouteAuthContext();
  const next = REFERENCE_RIGHTS_PATH + (account ? '?account=' + encodeURIComponent(account) : '');
  if (!userId) redirect('/login?next=' + encodeURIComponent(next));
  const locale = await resolveLocale();
  const copy = referenceRightsCopy[locale];
  const mismatch = Boolean(account && account !== referenceAccountBinding(userId));
  return <main className="mx-auto max-w-lg space-y-4 p-6">
    {mismatch ? <p role="alert">{copy.mismatch}</p> : await hasReferenceRights(userId)
      ? <p role="status">{copy.done}</p> : <ReferenceRightsForm userId={userId} locale={locale} />}
  </main>;
}
