import Link from 'next/link';
import type { reviewPage } from '@/server/reference-rights-review';
import { path, labels, reviewLink } from '../_lib/review';

const date = new Intl.DateTimeFormat('fr-FR',{dateStyle:'medium',timeStyle:'short',timeZone:'Europe/Madrid'});

export function ReviewHistory({ page, user, q, event, job }: {
  page: Awaited<ReturnType<typeof reviewPage>> | null; user?:string; q:string; event?:string; job?:string;
}) {
  const size = page?.count ?? 0;
  const href = (next:number) => reviewLink({user,q,event,job,page:next});
  return <section className="mt-5">
    <div className="ar-line mb-3">
      <h2>{user ? 'Historique du compte' : 'Dossiers ouverts'}{page ? ' · '+size.toLocaleString('fr-FR') : ''}</h2>
      <form className="ad-filter" key={q} action={path} method="get" role="search">
        {user && <input type="hidden" name="user" value={user}/>}
        {event && <input type="hidden" name="event" value={event}/>}
        {job && <input type="hidden" name="job" value={job}/>}
        <input type="search" name="q" maxLength={160} className="ad-input" aria-label="Rechercher un dossier"
          placeholder="Dossier, génération ou média" defaultValue={q}/>
        <button className="ad-button">Filtrer</button>
        {q && <Link className="text-sm" href={reviewLink({user,event,job})}>Effacer</Link>}
      </form>
    </div>
    {!page ? <p className="ar-alert">Historique indisponible.</p> : !size ? <p className="ar-empty">Aucun dossier dans cette sélection.</p> : <>
      <div className="ad-grid max-h-[58dvh]">
        <table aria-label={user ? 'Événements' : 'Dossiers ouverts'}>
          <thead><tr><th>Dossier</th><th>Événement</th><th>Date · Madrid</th><th>Génération</th><th>Média</th>{!user && <th>Compte</th>}</tr></thead>
          <tbody>{page.rows.map(row => <tr key={row.event_id} data-selected={event === row.event_id || undefined}>
            <td><Link prefetch={false} href={reviewLink({user:row.user_id,event:row.event_id})}>{row.case_ref} →</Link></td>
            <td><span className="ad-dot" data-tone={row.kind.endsWith('verified') ? 'good' : row.kind.endsWith('requested') ? 'warn' : 'bad'}>{labels[row.kind]}</span></td>
            <td>{date.format(row.recorded_at)}</td>
            <td>{row.job_id ? <Link prefetch={false} href={'/admin/jobs?jobId='+encodeURIComponent(row.job_id)}>{row.job_id}</Link> : '—'}</td>
            <td>{row.asset_id || '—'}</td>
            {!user && <td><Link prefetch={false} title={row.user_id} href={'/admin/users/'+row.user_id}>{row.user_id.slice(0,8)}…{row.user_id.slice(-6)}</Link></td>}
          </tr>)}</tbody>
        </table>
      </div>
      <nav className="ad-pager mt-3" aria-label="Pages des dossiers">
        <span>{page.start + 1}–{page.start + page.rows.length} sur {page.count}</span>
        <div>
          {page.page > 1 && <Link className="ad-button" prefetch={false} href={href(page.page-1)}>Précédente</Link>}
          {page.page < page.pages && <Link className="ad-button" prefetch={false} href={href(page.page+1)}>Suivante</Link>}
        </div>
      </nav>
    </>}
  </section>;
}
