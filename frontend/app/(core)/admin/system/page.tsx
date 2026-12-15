import { adminTimestamp } from '@/lib/admin/timestamp';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireAdmin } from '@/server/admin';
import { getAdminServiceNotice } from '@/server/app-settings';
import { fetchAdminAuditLogs } from '@/server/admin-audit';
import { ServiceNoticeForm } from '@/components/admin/ServiceNoticeForm';
import { ReportTable } from '@/components/admin/reports/ReportTable.client';
import { boundedRead } from '@/server/admin-overview-read';

export const metadata = { title: 'Message de service' };
export const dynamic = 'force-dynamic';

const dateTime = adminTimestamp('Europe/Madrid');

export default async function AdminSystemPage() {
  await requireAdmin().catch(() => notFound());
  const [notice, logs] = process.env.DATABASE_URL ? await Promise.all([
    boundedRead(() => getAdminServiceNotice(), 5000),
    boundedRead(() => fetchAdminAuditLogs({ limit: 6, action: 'SERVICE_NOTICE_UPDATE' }), 5000),
  ]) : [null, null];

  return <section className="ar-report">
    <header className="ad-heading">
      <h1>Message de service</h1>
      <Link href="/status" target="_blank" rel="noopener" className="ad-button">Voir la page publique ↗</Link>
    </header>
    {notice ? <ServiceNoticeForm initialNotice={notice}/>
      : <p role="alert" className="ar-alert">Impossible de vérifier l’état actuel de la bannière. L’édition est suspendue.</p>}
    <section className="mt-8">
      <div className="ar-line mb-3">
        <h2>Dernières modifications</h2>
        <Link href="/admin/audit?action=SERVICE_NOTICE_UPDATE" className="text-sm">Voir tout le journal →</Link>
      </div>
      {logs ? <ReportTable label="Historique du message de service" headings={['Date · Madrid', 'État', 'Admin', 'Extrait', 'Caractères']}
        alignLeft={[0,1,2,3]} empty="Aucun changement enregistré." rows={logs.map(log => {
          const meta = log.metadata;
          const state = meta?.enabled ? 'En ligne' : meta?.messageLength ? 'Brouillon' : 'Retiré';
          const by = log.adminEmail || log.adminId;
          const preview = typeof meta?.preview === 'string' ? meta.preview : null;
          return {
            key: String(log.id),
            values: [log.createdAt, state, by, preview, Number(meta?.messageLength) || 0],
            display: [dateTime.format(new Date(log.createdAt)), <span key="status" className="ad-dot" data-tone={meta?.enabled ? 'warn' : undefined}>{state}</span>,
              <Link key="admin" prefetch={false} href={`/admin/users/${encodeURIComponent(log.adminId)}`}>{by}</Link>,
              preview && <span key="preview" title={preview} className="ad-clip max-w-[36ch]">{preview}</span>],
          };
        })}/> : <p className="ar-note">Journal indisponible.</p>}
    </section>
  </section>;
}
