import { adminTimestamp } from '@/lib/admin/timestamp';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Download } from 'lucide-react';
import { requireAdmin } from '@/server/admin';
import { AdminDensity } from '@/components/admin/AdminDensity.client';
import { marketingPage, marketingFilters, type MarketingPeriod } from '@/server/admin-marketing';
import { boundedRead } from '@/server/admin-overview-read';

export const metadata = { title: 'Inscriptions marketing' };
export const dynamic = 'force-dynamic';
const fmt = adminTimestamp('Europe/Madrid');
const periods: [MarketingPeriod,string][] = [
  ['all','Toutes les dates'],['7d','7 derniers jours'],['30d','30 derniers jours'],['undated','Sans date'],
];

export default async function Marketing({searchParams}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireAdmin().catch(() => notFound());
  const params = await searchParams;
  const filters = marketingFilters(params);
  const scope = new URLSearchParams(filters);
  const path = '/admin/marketing';
  const page = process.env.DATABASE_URL ? await boundedRead(() => marketingPage(filters,Number(params.page)), 9500) : null;
  const summary = page?.summary;
  return <section className="ad-register">
    <header className="ad-heading">
      <h1>Inscriptions marketing</h1>
      <div className="ad-filter">
        {page && page.count > 0 && <a className="ad-button" download
          href={'/api/admin/marketing/opt-ins?format=csv&'+scope.toString()}
          title="Export de la sélection entière, toutes pages confondues">
          <Download size={15}/>CSV · {page.count.toLocaleString('fr-FR')}
        </a>}
        <AdminDensity/>
      </div>
    </header>
    {summary && <div className="ad-user-summary">
      <span>Accords actifs <strong>{summary.total.toLocaleString('fr-FR')}</strong></span>
      <Link href={path+'?range=7d'}>7 j <strong>{summary.week.toLocaleString('fr-FR')}</strong></Link>
      <Link href={path+'?range=30d'}>30 j <strong>{summary.month.toLocaleString('fr-FR')}</strong></Link>
      <Link href={path+'?range=undated'}>Sans date <strong>{summary.undated.toLocaleString('fr-FR')}</strong></Link>
      {summary.latest && <small>Dernier accord · {fmt.format(summary.latest)}</small>}
    </div>}
    <form method="get" action={path} className="ad-filter" key={scope.toString()} role="search">
      <input type="search" className="ad-input flex-1 min-w-[155px]" name="q" maxLength={200} aria-label="Adresse ou identifiant"
        placeholder="Adresse ou identifiant" defaultValue={filters.q}/>
      <select className="ad-input" name="range" aria-label="Date d’inscription" defaultValue={filters.range}>
        {periods.map(([id,label]) => <option key={id} value={id}>{label}</option>)}
      </select>
      <button className="ad-button" data-primary>Filtrer</button>
      {filters.q || filters.range !== 'all' ? <Link className="ad-text-link text-sm" href={path}>Effacer</Link> : null}
    </form>
    {!page ? <p className="ar-alert" role="alert">Impossible de charger les comptes ou les inscriptions. <a className="underline" href={path}>Réessayer sans filtre</a></p> : <>
      {!process.env.SUPABASE_SERVICE_ROLE_KEY && <p className="ar-alert">Annuaire indisponible. Recherche par identifiant uniquement. Les adresses resteront vides dans l’export.</p>}
      <p className="ar-note">Le CSV inclut l’adresse disponible, l’identifiant et la date de chaque accord actif dans la sélection, toutes pages confondues.</p>
      {page.rows.length ? <div className="ad-grid">
        <table aria-label="Inscriptions actives">
          <thead><tr><th>Adresse</th><th>Accord · Madrid</th><th>Identifiant</th><th aria-label="Dossier"/></tr></thead>
          <tbody>{page.rows.map(row => {
            const href = '/admin/users/'+encodeURIComponent(row.userId);
            return <tr key={row.userId}>
              <td><Link className="ad-text-link ad-clip max-w-[31ch]" title={row.email ?? row.userId}
                prefetch={false} href={href}>{row.email ?? 'Voir le compte'}</Link></td>
              <td>{row.optedInAt ? fmt.format(new Date(row.optedInAt)) : 'Sans date'}</td>
              <td className="text-text-muted">{row.userId}</td>
              <td className="ad-num"><Link prefetch={false} href={href}>Dossier →</Link></td>
            </tr>;
          })}</tbody>
        </table>
      </div> : <div className="ad-grid-empty"><p>Aucune inscription dans cette sélection.</p><Link href={path}>Toutes les inscriptions</Link></div>}
      {page.rows.length > 0 && <nav className="ad-pager" aria-label="Pages des inscrits">
        <span>{page.start + 1}–{page.start + page.rows.length} sur {page.count.toLocaleString('fr-FR')}</span>
        <div>
          {page.page > 1 && <Link className="ad-button" prefetch={false} href={path+'?'+scope+'&page='+(page.page-1)}>Précédente</Link>}
          {page.page < page.pages && <Link className="ad-button" prefetch={false} href={path+'?'+scope+'&page='+(page.page+1)}>Suivante</Link>}
        </div>
      </nav>}
    </>}
  </section>;
}
