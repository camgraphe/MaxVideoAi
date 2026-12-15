import Link from 'next/link';
import { ReportTable } from '@/components/admin/reports/ReportTable.client';
import { ReportTools } from '@/components/admin/reports/ReportSummary';
import type { ReviewList, ReviewListFilter } from '@/server/admin-studio-review/contracts';
import { reviewProgressLabel, reviewStateLabel } from './StudioReviewStatus';

const date=new Intl.DateTimeFormat('fr-FR',{dateStyle:'short',timeStyle:'short',timeZone:'UTC'});
const shortId=(value:string)=>value.length>15 ? value.slice(0,8)+'…'+value.slice(-4):value;

export function AdminStudioList({data,filter,invalid=false}:{data?:ReviewList; filter?:ReviewListFilter; invalid?:boolean}) {
  const pageHref = (page:number) => '/admin/studio?' + new URLSearchParams(Object.entries({...filter,page})
    .filter(([,value])=>value!==undefined).map(([key,value])=>[key,String(value)]));
  return <div className="ar-report space-y-4">
    <header className="ad-heading">
      <div><h1>Journal Studio</h1><p>Demandes conservées · Projets supprimés exclus · Horaires UTC</p></div>
      <Link prefetch={false} href="/admin/assistants?source=studio#revues" className="ad-button">Évaluations internes</Link>
    </header>
    <div className="ar-line">
      <form className="ad-filter flex-auto" action="/admin/studio" key={pageHref(0)}>
        {filter?.limit && <input type="hidden" name="limit" value={filter.limit}/>}
        <input aria-label="Identifiant du compte" name="userId" placeholder="ID du compte" defaultValue={filter?.userId} maxLength={128} className="ad-input min-w-0 flex-auto"/>
        <input aria-label="Identifiant du projet" name="projectId" placeholder="ID du projet" defaultValue={filter?.projectId} maxLength={128} className="ad-input min-w-0 flex-auto"/>
        <select name="state" className="ad-input" aria-label="État" defaultValue={filter?.state??''}>
          <option value="">Tous les états</option>
          {['thinking','ready','failed'].map(id=><option key={id} value={id}>{reviewStateLabel(id)}</option>)}
        </select>
        <select name="completion" aria-label="Avancement" defaultValue={filter?.completion??''} className="ad-input">
          <option value="">Toutes les demandes</option><option value="incomplete">À poursuivre</option>
        </select>
        <button type="submit" className="ad-button" data-primary>Filtrer</button>
        {(invalid || filter?.completion || filter?.state || filter?.projectId || filter?.userId) &&
          <Link className="text-xs" prefetch={false} href="/admin/studio">Effacer</Link>}
      </form>
      <ReportTools/>
    </div>
    <p className="ar-note">Une réponse enregistrée peut rester à poursuivre. Vérifiez le détail des actions et le devis pour connaître le résultat. La lecture du contenu est volontaire et journalisée.</p>
    {invalid ? <p className="ar-alert">Filtres invalides. Vérifiez le compte, le projet, l’état et la page demandée.</p> :
      data?.status==='unavailable' ? <p className="ar-alert">Le journal est indisponible. Impossible de vérifier les demandes Studio.</p> :
      data?.status==='available' ? <>
        <ReportTable label="Demandes Studio" headings={['Date (UTC)','Compte','Projet','Réponse','Suite','Essais']}
          alignLeft={[0,1,2,3,4]} empty="Aucune demande ne correspond aux filtres." rows={data.turns.map(turn=>({
            key:`${turn.userId}:${turn.projectId}:${turn.requestId}`,
            values:[turn.createdAt,turn.userId,turn.projectId,turn.state,reviewProgressLabel(turn),turn.attempts],
            display:[
              <Link key="turn" prefetch={false} title={'Examiner '+turn.requestId}
                href={`/admin/studio/${encodeURIComponent(turn.requestId)}?${new URLSearchParams({userId:turn.userId,projectId:turn.projectId})}`}>
                {date.format(new Date(turn.createdAt))} ↗
              </Link>,
              <Link key="user" prefetch={false} title={turn.userId} href={'/admin/users/'+encodeURIComponent(turn.userId)}>{shortId(turn.userId)}</Link>,
              <Link key="project" prefetch={false} title={turn.projectId}
                href={'/admin/studio?'+new URLSearchParams({userId:turn.userId,projectId:turn.projectId})}>{shortId(turn.projectId)}</Link>,
              <span className="ad-dot" key="state" data-tone={turn.state==='failed'?'bad':turn.state==='thinking'?'warn':undefined}>{reviewStateLabel(turn.state)}</span>,
              <span key="progress" className={turn.incomplete?'text-warning':'text-text-muted'}>{reviewProgressLabel(turn)}</span>,
            ],
          }))}/>
        <nav className="ad-pager" aria-label="Pages du journal Studio">
          <span>Page {(filter?.page??0)+1} · {data.turns.length} résultat{data.turns.length===1?'':'s'}</span>
          <div>
            {filter && filter.page>0 && <Link prefetch={false} className="ad-button" href={pageHref(filter.page-1)}>Précédente</Link>}
            {data.hasMore && filter && filter.page<100 && <Link prefetch={false} className="ad-button" href={pageHref(filter.page+1)}>Suivante</Link>}
          </div>
        </nav>
      </> : null}
    <details className="ar-info"><summary>Couverture de l’historique</summary>
      <p>Les instructions, versions d’outils et contexte historique complet ne sont pas conservés.
        Les conversations des assistants externes sont absentes. Le rapport <Link prefetch={false} href="/admin/mcp">MCP</Link> donne les actions observées par le serveur.</p>
    </details>
  </div>;
}
