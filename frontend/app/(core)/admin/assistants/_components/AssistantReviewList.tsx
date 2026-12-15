import Link from 'next/link';
import { ReportTable } from '@/components/admin/reports/ReportTable.client';
import { reviewIssues, type AssistantReviewFilter, type ReviewItem, type ReviewList } from '@/server/admin-assistant-review/contracts';
import type { MiloMetrics } from '@/server/admin-assistant-review/milo-metrics';
import { MiloOverview } from './MiloOverview';
import { MILO_LEVELS } from '@/lib/studio/assistance-contract';
import { sourceLabels, issueLabels, verdictLabels, stateLabels } from './review-labels';

export { sourceLabels };
// Old client selection keys can now address different provider models.
// Only the audited usage detail has the actual provider identity.
export function assistantLabel(item: ReviewItem) {
  if (item.source === 'mcp') return 'Modèle hôte inconnu';
  const level = Object.values(MILO_LEVELS).find(value => value.model === item.assistantModel);
  return level ? 'Milo ' + level.label : item.assistantModel ?? 'Voir les appels';
}

export const reviewHref = (item: ReviewItem) => `/admin/assistants/${item.requestId}?${new URLSearchParams({ source: item.source, userId: item.userId, scopeId: item.scopeId })}`;
const listHref = (filter: Partial<AssistantReviewFilter>) => '/admin/assistants?' +
  new URLSearchParams(Object.entries(filter).filter(([,v])=>v!==undefined).map(([k,v])=>[k,String(v)]));
const shorten = (value:string) => value.length>16 ? value.slice(0,8)+'…'+value.slice(-4) : value;
const date = new Intl.DateTimeFormat('fr-FR',{dateStyle:'short',timeStyle:'short',timeZone:'UTC'});

type Props={data?:ReviewList; filter?:AssistantReviewFilter; metrics?:MiloMetrics; invalid?:boolean};

export function AssistantReviewList({data,filter,metrics,invalid}:Props) {
  const list=<ReviewResults data={data} filter={filter} invalid={invalid}/>;
  const filtered=filter && (filter.userId || filter.state || filter.mediaModel || filter.issue || filter.verdict || filter.page || filter.source!=='composer');
  return metrics ? <MiloOverview metrics={metrics} period={filter?.miloRange ?? '30d'}
    href={miloRange=>listHref({...filter,miloRange})} initial={filtered?'revues':undefined}>{list}</MiloOverview> :
    <div className="ar-report space-y-4">
      <header className="ad-heading">
        <h1>{filter?.scopeId?'Fil de la demande':filter?.source==='mcp'?'Préparations MCP':'Revue des demandes'}</h1>
        <div className="ar-title-actions">
          <Link className="ad-button" prefetch={false} href="/admin/assistants">Bilan de Milo</Link>
          <Link className="ad-button" prefetch={false} href="/admin/mcp">Activité MCP</Link>
        </div>
      </header>
      {list}
    </div>;
}

function ReviewResults({data,filter,invalid}:Props) {
  const pageHref = (page:number) => listHref({...filter,page})+'#revues';
  const filtered=filter?.scopeId || filter?.mediaModel || filter?.state;
  return <>
    <form action="/admin/assistants#revues" className="space-y-2 min-w-0" key={listHref(filter??{})}>
      {filter?.miloRange && <input type="hidden" name="miloRange" value={filter.miloRange}/>}
      {filter?.limit && <input type="hidden" name="limit" value={filter.limit}/>}
      <div className="ad-filter">
        <select aria-label="Source" name="source" defaultValue={filter?.source??'composer'} className="ad-input">
          {Object.entries(sourceLabels).map(([value,label])=><option key={value} value={value}>{label}</option>)}
        </select>
        <input aria-label="Identifiant du compte" name="userId" defaultValue={filter?.userId} placeholder="ID du compte" maxLength={128} className="ad-input min-w-0 flex-auto"/>
        <select aria-label="Évaluation" name="verdict" defaultValue={filter?.verdict??''} className="ad-input">
          <option value="">Tous les avis</option>{Object.entries(verdictLabels).map(([id,label])=><option key={id} value={id}>{label}</option>)}
        </select>
        <select aria-label="Problème" name="issue" defaultValue={filter?.issue??''} className="ad-input">
          <option value="">Tous les motifs</option>{reviewIssues.map(issue=><option value={issue} key={issue}>{issueLabels[issue]}</option>)}
        </select>
        <button type="submit" className="ad-button" data-primary>Filtrer</button>
        <Link prefetch={false} className="text-xs" href={listHref({miloRange:filter?.miloRange})+'#revues'}>Effacer</Link>
      </div>
      <details className="ar-info" open={!!filtered}>
        <summary>Conversation, modèle et état</summary>
        <div className="ad-filter mt-2">
          {([['scopeId','ID de conversation, projet ou devis'],['mediaModel','ID du modèle média'],['state','État enregistré']] as const).map(([key,label])=>
            <input key={key} className="ad-input min-w-0 flex-auto" name={key} aria-label={label} placeholder={label} defaultValue={filter?.[key]} maxLength={128}/>)}
        </div>
      </details>
    </form>
    <p className="ar-note">{filter?.scopeId?'Du plus ancien au plus récent. ':'Du plus récent au plus ancien. '}
      Liste indépendante de la période du bilan. Seules les métadonnées sont visibles ici. Toute lecture du contenu est journalisée.
      {filter?.source==='mcp' ? ' Les préparations vidéo et image OAuth sont visibles ici. Les conversations et appels de l’hôte restent inconnus.' :
        filter?.source==='studio' ? ' Plusieurs modèles peuvent être utilisés dans un échange. Consulter les actions pour en voir le détail.' : ''}
    </p>
    {invalid ? <p className="ar-alert">Filtres invalides. Vérifiez les identifiants, la période et la page demandée.</p> :
      data?.status==='unavailable'? <p className="ar-alert">La source est indisponible. Impossible de vérifier les demandes.</p> :
      data?.status==='available' ? <>
        <ReportTable label="Demandes enregistrées" headings={['Date (UTC)','Compte','Contexte','Assistant','Média','État','Avis']}
          alignLeft={[0,1,2,3,4,5,6]} empty="Aucune demande ne correspond à ces filtres." rows={data.items.map(item=>{
            const verdict=item.reviewVerdict??'unreviewed';
            return {
              key:`${item.userId}:${item.scopeId}:${item.requestId}`,
              values:[item.createdAt,item.userId,item.scopeId,assistantLabel(item),item.mediaModel,item.state,verdict],
              display:[
                <Link prefetch={false} key="date" href={reviewHref(item)} title={`Examiner la demande ${item.requestId}`}>
                  {date.format(new Date(item.createdAt))} ↗
                </Link>,
                <Link prefetch={false} key="user" title={item.userId} href={'/admin/users/'+encodeURIComponent(item.userId)}>{shorten(item.userId)}</Link>,
                <Link prefetch={false} key="context" title={item.scopeId} href={listHref({source:item.source,userId:item.userId,scopeId:item.scopeId})}>
                  {item.source==='mcp'?'Devis':'Fil'} · {shorten(item.scopeId)}
                </Link>,
                undefined,undefined,item.state ? stateLabels[item.state]??item.state : 'Inconnu',
                <Link prefetch={false} key="review" href={reviewHref(item)}><span className="ad-dot"
                  data-tone={verdict==='useful'?'good':verdict==='needs_work'?'warn':undefined}>{verdictLabels[verdict]??verdict}</span></Link>,
              ],
            };
          })}/>
        <nav className="ad-pager" aria-label="Pages des demandes">
          <span>Page {(filter?.page??0)+1} · {data.items.length} résultat{data.items.length===1?'':'s'}</span>
          <div>
            {filter && filter.page>0 && <Link prefetch={false} className="ad-button" href={pageHref(filter.page-1)}>Précédente</Link>}
            {data.hasMore && filter && filter.page<100 && <Link prefetch={false} className="ad-button" href={pageHref(filter.page+1)}>Suivante</Link>}
          </div>
        </nav>
      </> : null}
  </>;
}
