import { adminTimestamp } from '@/lib/admin/timestamp';
import { Suspense } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { ArrowRight, CircleAlert, Film, Plus } from 'lucide-react';
import { buildAdminUsersHref } from '@/lib/admin/registration-reporting';
import { overviewTrends, type TrendKey, type TrendStyle } from '@/lib/admin/overview-trends';
import type { AdminOverview } from '@/server/admin-overview';
import type { OverviewActivity } from '@/server/admin-overview-activity';
import { DashboardModels } from './DashboardModels.client';
import { DashboardActivity } from './DashboardActivity.client';
import './overview.css';

const timestamp = adminTimestamp('Europe/Madrid', 'day');
const time = (value: string) => timestamp.format(new Date(value));
const loading = <p className="ov-quiet" role="status">Chargement…</p>;

async function Gallery({ data }: { data: OverviewActivity['gallery'] }) {
  const gallery = await data;
  return <>
    <Link href="/admin/playlists" prefetch={false} aria-label="Organiser les vidéos de la galerie principale" className="ov-gallery">
      {gallery?.posters.length ? gallery.posters.map((url,i) => <span key={i}>
        {url ? <Image src={url} alt="" fill unoptimized sizes="240px"/> : <Film size={19}/>}
      </span>) : <div className="ov-quiet">{gallery ? 'Aucune vidéo publiée' : 'Aperçu indisponible'}</div>}
    </Link>
    <div className="ov-gallery-links">
      <Link href="/examples" prefetch={false} target="_blank" rel="noreferrer">Galerie principale{gallery ? ' · ' + gallery.total : ''}</Link>
      <Link href="/admin/playlists?add=1" prefetch={false}><Plus size={14}/>Ajouter une vidéo</Link>
    </div>
  </>;
}

async function RankedModels({ data }: { data: OverviewActivity['models'] }) {
  return <DashboardModels models={await data}/>;
}

async function FailureLink({ data }: { data: OverviewActivity['failures'] }) {
  const count = await data;
  return <Link href="/admin/jobs?outcome=failed_action_required" title="Consulter tous les échecs à traiter"
    prefetch={false} className="ov-failures" data-alert={Boolean(count)}>
    <CircleAlert size={14}/>Échecs à traiter sur la période · {count ?? 'indisponible'} <ArrowRight size={13}/>
  </Link>;
}

async function Accounts({ data }: { data: AdminOverview }) {
  const summary = await data.users?.summary;
  return <section>
    <h2>Nouveaux comptes</h2>
    <Link href={buildAdminUsersHref(data.window,data.excludeInternal)} prefetch={false}>Voir les inscriptions de la période</Link>
    {summary ? <p>{summary.confirmed} confirmés · {summary.syncedProfiles === null ? 'Profils indisponibles' : summary.syncedProfiles + ' profils synchronisés'}</p> : null}
    {data.users?.recent.length ? data.users.recent.map(account => <Link className="ov-recent" prefetch={false} key={account.id}
      href={`/admin/users/${encodeURIComponent(account.id)}`}>
      <span>{account.email || account.id}</span><time dateTime={account.createdAt}>{time(account.createdAt)}</time>
    </Link>) : <p>{data.users ? 'Aucun compte créé.' : 'Inscriptions indisponibles.'}</p>}
  </section>;
}

const receiptNames: Record<string, string> = { charge: 'Débit', topup: 'Recharge', refund: 'Remboursement', discount: 'Remise', tax: 'Taxe' };
async function RecentTransactions({ data }: { data: OverviewActivity['recent'] }) {
  const recent = await data;
  return <section>
    <h2>Mouvements récents</h2>
    <Link href="/admin/transactions" prefetch={false}>Tout le journal</Link>
    {recent?.length ? recent.map(row => <Link key={row.id} href={`/admin/transactions?receipt=${row.id}`} prefetch={false} className="ov-recent">
      <span>#{row.id} · {receiptNames[row.type] ?? row.type}</span>
      <time dateTime={row.created_at}>{time(row.created_at)}</time>
      <strong>{(row.amount_cents / 100).toLocaleString('fr-FR', { minimumFractionDigits: 2 })} {row.currency || 'USD'}</strong>
    </Link>) : <p>{recent ? 'Aucun mouvement.' : 'Journal indisponible.'}</p>}
  </section>;
}

export function AdminDashboardView({ data, ...settings }: {
  data: AdminOverview; focus?: TrendKey; format?: TrendStyle; compare: boolean; weekly: boolean; asOf?: string;
}) {
  const { activity, window } = data;
  const engineParams = new URLSearchParams({ range: window.period, excludeAdmin: data.excludeInternal ? '1' : '0', asOf: window.to });
  if (window.period === 'custom') engineParams.set('days', String(window.days));
  return <div className="ad-overview">
    <DashboardActivity key={window.to} trends={overviewTrends(data.comparison)} range={window} prior={data.previous}
      excludeInternal={data.excludeInternal} {...settings}/>
    <div className="ov-lower">
      <section>
        <div className="ov-sub">
          <h2>Modèles</h2><span>Générations terminées</span>
          <Link href={`/admin/engines?${engineParams}`} prefetch={false}>Tout voir <ArrowRight size={14}/></Link>
        </div>
        <Suspense fallback={loading}><RankedModels data={activity.models}/></Suspense>
      </section>
      <section>
        <div className="ov-sub">
          <h2>Pages exemples</h2><Link href="/admin/playlists" prefetch={false}>Organiser <ArrowRight size={14}/></Link>
        </div>
        <Suspense fallback={loading}><Gallery data={activity.gallery}/></Suspense>
      </section>
    </div>
    <div className="ov-status">
      <Suspense fallback={loading}><FailureLink data={activity.failures}/></Suspense>
      <span>Actualisé le {time(data.loadedAt)} · {data.window.timeZone}</span>
    </div>
    <details className="ov-secondary">
      <summary>Nouveaux comptes et mouvements récents</summary>
      <div>
        <Suspense fallback={loading}><Accounts data={data}/></Suspense>
        <Suspense fallback={loading}><RecentTransactions data={activity.recent}/></Suspense>
      </div>
    </details>
  </div>;
}
