import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireAdmin } from '@/server/admin';
import { readLegalRegistry } from '@/server/admin-legal';
import { AdminPageHeader } from '@/components/admin-system/shell/AdminPageHeader';
import { LegalRegistry } from './_components/LegalRegistry.client';

export const metadata = { title: 'Documents et consentements' };
export const dynamic = 'force-dynamic';

export default async function AdminLegalPage() {
  await requireAdmin().catch(() => notFound());
  const { documents, reconsent } = await readLegalRegistry();
  return <section className="ar-report">
    <AdminPageHeader title="Documents et consentements"
      description="Versions de référence utilisées pour le recueil des accords."
      actions={<Link className="ad-button" href="/admin/legal/export">Préparer un export CSV</Link>}/>
    {documents.length ? <LegalRegistry documents={documents} reconsent={reconsent}/>
      : <p className="ar-alert">Le registre est indisponible. Vérifie la connexion à la base de données.</p>}
  </section>;
}
