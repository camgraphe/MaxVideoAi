import Link from 'next/link';
import { ReportRows } from '@/components/admin/reports/ReportSummary';
import type { ReviewTurn } from '@/server/admin-studio-review/contracts';
import { StudioReviewReveal } from './StudioReviewReveal.client';
import { reviewProgressLabel, reviewStateLabel } from './StudioReviewStatus';

export function AdminStudioDetail({turn, unavailable=false}:{turn?:ReviewTurn; unavailable?:boolean}) {
  return <div className="ar-report space-y-4">
    <header className="ad-heading">
      <div><h1>Demande Studio</h1>{turn && <p>{new Date(turn.createdAt).toLocaleString('fr-FR',{timeZone:'UTC'})} UTC</p>}</div>
      <Link prefetch={false} className="ad-button" href="/admin/studio">Retour au journal</Link>
    </header>
    {unavailable || !turn ? <p className="ar-alert">Demande indisponible. Aucun contenu n’a été ouvert.</p> : <>
      <div className="ar-two break-all">
        <ReportRows title="Demande" rows={[
          ['Compte',<Link prefetch={false} key="user" href={'/admin/users/'+encodeURIComponent(turn.userId)}>{turn.userId}</Link>],
          ['Projet',turn.projectId],['Demande',turn.requestId],['Devis',turn.quoteId],
        ]}/>
        <ReportRows title="Avancement" rows={[
          ['Réponse',reviewStateLabel(turn.state)],['Suite',reviewProgressLabel(turn)],['Essais du modèle',turn.attempts],
        ]} description="Le résultat de la préparation se vérifie dans les actions et le devis."/>
      </div>
      <Link prefetch={false} className="block text-sm" href={`/admin/assistants/${turn.requestId}?${new URLSearchParams({source:'studio',userId:turn.userId,scopeId:turn.projectId})}`}>
        Examiner le contexte et les évaluations internes ↗
      </Link>
      <StudioReviewReveal key={`${turn.userId}:${turn.projectId}:${turn.requestId}`}
        scope={{userId:turn.userId,projectId:turn.projectId,requestId:turn.requestId}}/>
    </>}
  </div>;
}
