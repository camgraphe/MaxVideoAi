import Link from 'next/link';
import { ReportRows } from '@/components/admin/reports/ReportSummary';
import type { ReviewItem } from '@/server/admin-assistant-review/contracts';
import { AssistantReview } from './AssistantReview.client';
import { sourceLabels, assistantLabel } from './AssistantReviewList';
import { stateLabels } from './review-labels';

export function AssistantReviewDetail({item}:{item?:ReviewItem}) {
  const timeline=item?'/admin/assistants?'+new URLSearchParams({source:item.source,userId:item.userId,scopeId:item.scopeId}):'/admin/assistants#revues';
  return <div className="ar-report space-y-4">
    <header className="ad-heading">
      <div>
        <h1>{item ? sourceLabels[item.source]+' · Revue de la demande' : 'Revue de la demande'}</h1>
        {item && <p>{new Date(item.createdAt).toLocaleString('fr-FR',{timeZone:'UTC'})} UTC · {assistantLabel(item)} · {item.state ? stateLabels[item.state]??item.state : 'État inconnu'}</p>}
      </div>
      <Link prefetch={false} href={timeline} className="ad-button">Retour au fil</Link>
    </header>
    {!item ? <p className="ar-alert">Demande indisponible. Aucun contenu n’a été ouvert.</p> : <>
      <details className="ar-info break-all"><summary>Compte, demande et modèles</summary>
        <div className="ar-two min-w-0">
          <ReportRows rows={[
            ['Compte',<Link key="owner" prefetch={false} href={'/admin/users/'+encodeURIComponent(item.userId)}>{item.userId}</Link>],
            ['Contexte',item.scopeId],['Demande',item.requestId],
          ]}/>
          <ReportRows rows={[['Espace',item.surface??'Voir les actions'],['Modèle média',item.mediaModel??'Voir les actions'],['Assistant',assistantLabel(item)]]}/>
        </div>
      </details>
      <AssistantReview key={`${item.source}:${item.userId}:${item.scopeId}:${item.requestId}`}
        scope={{source:item.source,userId:item.userId,scopeId:item.scopeId,requestId:item.requestId}}/>
    </>}
  </div>;
}
