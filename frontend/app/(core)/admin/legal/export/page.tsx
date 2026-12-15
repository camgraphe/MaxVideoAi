import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireAdmin } from '@/server/admin';
import { consentScope, consentDocuments, consentPreview } from '@/server/admin-consents';
import { boundedRead } from '@/server/admin-overview-read';
import { AdminPageHeader } from '@/components/admin-system/shell/AdminPageHeader';
import { ExportScope } from './_components/ExportScope.client';

export const metadata = { title: 'Exporter les consentements' };
export const dynamic = 'force-dynamic';

export default async function ConsentExport({searchParams}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireAdmin().catch(() => notFound());
  const params = await searchParams;
  const get = (key: string, fallback = '') => typeof params[key] === 'string' ? params[key] : fallback;
  const today = new Date();
  const from = get('from', new Date(today.getTime() - 6 * 86400000).toISOString().slice(0,10));
  const to = get('to', today.toISOString().slice(0,10));
  const doc = get('doc');
  const columns = get('columns') === 'full' ? 'full' : 'standard';
  const query = new URLSearchParams({ from, to, doc, columns });
  const scope = consentScope(query);
  const [documents, preview] = process.env.DATABASE_URL ? await Promise.all([
    boundedRead(() => consentDocuments(), 5000),
    scope.invalid ? null : boundedRead(() => consentPreview(scope), 6500),
  ]) : [null, null];
  return <section className="ar-report">
    <AdminPageHeader title="Exporter les consentements"
      description="Une ligne par compte, document et version. Les inscriptions marketing ont leur propre export."
      actions={<Link className="ad-button" href="/admin/marketing">Inscriptions marketing →</Link>}/>
    <ExportScope key={query.toString()} documents={documents ?? []} initial={{from,to,doc,columns}}
      invalid={scope.invalid || [from, to].some(value => value && value.length !== 10)}
      preview={preview ? { total:preview.total, accounts:preview.accounts, accepted:preview.accepted,
        earliest:preview.earliest?.toISOString() ?? null, latest:preview.latest?.toISOString() ?? null } : null}/>
  </section>;
}
