import type { ReactNode } from 'react';
import { ReportRows } from '@/components/admin/reports/ReportSummary';
import { ReportTable } from '@/components/admin/reports/ReportTable.client';
import type { ReviewDetail, ReviewSource, ReviewUsage } from '@/server/admin-studio-review/contracts';

const usdNano=(amount:string|null)=>amount===null?null:
  `${BigInt(amount)/BigInt(1_000_000_000)},${(BigInt(amount)%BigInt(1_000_000_000)).toString().padStart(9,'0')} USD`;
const dollars = new Intl.NumberFormat('fr-FR',{style:'currency',currency:'USD',currencyDisplay:'narrowSymbol'}).format;
const usdCents=(amount:number|null)=>amount===null?null:dollars(amount/100);

function Source<T>({title,data,children}:{title:string;data:ReviewSource<T>;children:(items:T[])=>ReactNode}) {
  return <details className="ar-info" open={title==='Actions'}>
    <summary>{title} · {data.status==='unavailable'?'Source indisponible':data.items.length+(data.truncated?'+':'')}</summary>
    {data.status==='unavailable' ? <p className="ar-alert">Source indisponible. Le contenu ne peut pas être vérifié.</p> :
      !data.items.length ? <p className="ar-note">Aucune trace conservée pour cette demande.</p> :
      <>{children(data.items)}{data.truncated && <p className="ar-alert">Seuls les 20 premiers éléments sont affichés.</p>}</>}
  </details>;
}
function UsageRows({rows}:{rows:ReviewUsage[]}) {
  return <ReportTable label="Utilisation des modèles" headings={['Modèle','État','Entrée','Cache','Sortie','Raisonnement','Délai (ms)']} alignLeft={[0,1]}
    rows={rows.map((row,i)=>({key:String(i),values:[row.model,row.state,row.inputTokens,row.cachedTokens,row.outputTokens,row.reasoningTokens,row.elapsedMs]}))}/>;
}

export function StudioReviewEvidence({detail}:{detail:ReviewDetail}) {
  return <div className="space-y-4">
    <p className="ar-note break-words">Accès · {detail.accessId}. Historique partiel, hors versions des instructions, des outils et des conversations externes. Le décompte des jetons de raisonnement exclut leur contenu.</p>
    <div className="ar-two whitespace-pre-wrap break-words text-sm">
      <section><h2>Demande</h2><p>{detail.message??'Aucun texte conservé.'}</p></section>
      <section><h2>Réponse visible</h2><p>{detail.reply??'Aucune réponse finale conservée. La demande peut être incomplète.'}</p></section>
    </div>
    <Source title="Actions" data={detail.actions}>{rows=>
      <ReportTable label="Actions enregistrées" headings={['Action','État','Résultat','Modèle','Erreur','Révision','Date (UTC)']} alignLeft={[0,1,2,3,4,6]}
        rows={rows.map((row,i)=>({key:String(i),values:[row.action,row.state,row.ok===null?null:row.ok?'Réussite':'Échec',row.modelId,row.errorCode,row.observedRevision,row.createdAt]}))}/>
    }</Source>
    <Source title="Modèles de conversation" data={detail.responses}>{rows=><UsageRows rows={rows}/>}</Source>
    <Source title="Ancien assistant image" data={detail.legacyUsage}>{rows=><UsageRows rows={rows}/>}</Source>
    <Source title="Coûts et facturation client" data={detail.assistance}>{rows=><div className="ar-two">
      {rows.map((row,i)=><ReportRows key={i} title={[row.model,row.mode,row.state].filter(Boolean).join(' · ')} rows={[
        ['Estimation fournisseur',[usdNano(row.providerMinNanoUsd)??'—',usdNano(row.providerMaxNanoUsd)??'—'].join(' – ')],
        ['Montant client débité',row.state==='settled'?usdCents(row.chargedCents):'Non soldé'],
        ['Réserve fournisseur',usdNano(row.reservedNanoUsd)],
        ['Réservation client initiale',usdCents(row.reservedCents)],
        ['Réservation libérée par le support',usdCents(row.waivedCents)],
        ['Modèle retourné',row.returnedModel],
        ['Politique / prix fournisseur / tarif',[row.policyVersion??'—',row.rateVersion??'—',row.tariffVersion??'—'].join(' / ')],
      ]} description="Une réservation client libérée ne réduit pas le coût fournisseur." />)}
    </div>}</Source>
  </div>;
}
