'use client';

import { adminTimestamp } from '@/lib/admin/timestamp';
import { useState } from 'react';
import { Download, Save, Trash2 } from 'lucide-react';
import { AdminDrawer } from '@/components/admin/AdminDrawer.client';
import { ReportSummary } from '@/components/admin/reports/ReportSummary';
import { ReportTimeline } from '@/components/admin/reports/ReportTimeline.client';
import { ReviewReplay } from './ReviewReplay.client';
import { qualityCsv, qualityReasons, qualitySummary, reviewSelection, type QualityGroup, type QualityMark, type QualityReason } from '@/lib/admin/quality-review';
import {
  qualityBatch, reviewHistoryCsv, reviewTrend, serializeQuality, surfaceLabel,
  type QualityPeriod, type QualityRecord,
} from '@/lib/admin/quality-history';
import { removeReview, storeReview } from '@/lib/admin/quality-storage';
import type { useReviewQuality } from './ReviewQuality.client';
import type { useQualityHistory } from './useQualityHistory';

type Props = { history:ReturnType<typeof useQualityHistory>; quality:ReturnType<typeof useReviewQuality>; onClose:()=>void };
const percent=new Intl.NumberFormat('fr-FR',{style:'percent',maximumFractionDigits:1});
const dateTime=adminTimestamp('UTC');
const signed=new Intl.NumberFormat('fr-FR',{maximumFractionDigits:1,signDisplay:'exceptZero'});

function download(csv:string) {
  const link=document.createElement('a');
  link.href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
  link.download=`revue-qualite-${new Date().toISOString().slice(0,10)}.csv`;
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),5000);
}

type GroupRow = QualityGroup & {delta?:number|null; previous?:number};

type Inspect = (row:QualityGroup, mark:QualityMark, reason?:QualityReason) => void;

function QualityTable({rows,comparison,inspect}:{rows:GroupRow[];comparison:boolean;inspect?:Inspect}) {
  return <div className="ad-grid qa-table">
    <table aria-label="Avis par modèle">
      <thead><tr><th>Modèle</th><th>Type</th><th className="ad-num">Avis</th><th className="ad-num">Réussis</th>
        {comparison && <th className="ad-num">Évolution</th>}
        <th className="ad-num">À revoir</th><th>Points à améliorer</th>
      </tr></thead>
      <tbody>{rows.map(row=>{
        const count=row.good+row.issue;
        const show=(mark:QualityMark,text:string,reason?:QualityReason)=>{
          if (!inspect || !row[mark]) return text;
          const name=reason ? qualityReasons[reason] : mark==='good' ? 'Réussis' : 'À revoir';
          return <button type="button" className="qa-inspect"
            aria-label={`Examiner · ${name} · ${row.model} · ${surfaceLabel(row.surface)}`}
            onClick={()=>inspect(row,mark,reason)}>{text}</button>;
        };
        return <tr key={JSON.stringify([row.model,row.surface])}>
          <td><strong>{row.model}</strong></td><td>{surfaceLabel(row.surface)}</td>
          <td className="ad-num" data-caption="Avis">{count}</td>
          <td className="ad-num" data-caption="Réussis">{show('good',row.good+' · '+percent.format(row.good/count))}</td>
          {comparison && <td className="ad-num qa-change" data-empty={row.delta==null||undefined}>{row.delta==null?'—':
            <span data-trend={Math.sign(row.delta)}>{signed.format(row.delta)} pts <small>({row.previous} avis)</small></span>}</td>}
          <td className="ad-num" data-caption="À revoir">{show('issue',String(row.issue))}</td>
          <td data-empty={!row.issue||undefined}>{[...row.reasons].sort((a,b)=>b[1]-a[1]).map(([key,n],i)=><span key={key}>{i?' · ':''}{show('issue',qualityReasons[key]+' × '+n,key)}</span>)}{!row.issue && '—'}</td>
        </tr>;
      })}</tbody>
    </table>
  </div>;
}

function Summary({total,issues}:{total:number;issues:number}) {
  return <ReportSummary label="Avis manuels" items={[
    {label:'Avis',value:total,tone:'blue'},
    {label:'Réussis',value:total-issues,tone:'green'},
    {label:'À revoir',value:issues,tone:issues?'amber':undefined},
    {label:'Part de réussites',value:total?percent.format((total-issues)/total):'—'},
  ]}/>;
}

function History({records,now,onRemove}:{records:QualityRecord[];now:number;onRemove:(keys:string[])=>void}) {
  const [period,setPeriod]=useState<QualityPeriod>(30);
  const [surface,setSurface]=useState('');
  const [model,setModel]=useState('');
  const [pending,setPending]=useState<string[]|null>(null);
  if(!records.length) return <p className="ar-empty">Aucun bilan conservé sur ce navigateur. Évaluez les créations, puis choisissez « Conserver ce bilan » dans la revue en cours.</p>;
  const allRows=records.flatMap(batch=>batch.rows);
  const surfaces=Array.from(new Set(allRows.map(row=>row.surface)));
  const selectedSurface=surfaces.some(s=>s===surface)?surface:'';
  const models=Array.from(new Set(allRows.filter(row=>!selectedSurface||row.surface===selectedSurface).map(row=>row.model))).sort((a,b)=>a.localeCompare(b,'fr'));
  const selectedModel=models.includes(model)?model:'';
  const trend=reviewTrend(records,period,now,{surface:selectedSurface,model:selectedModel});
  return <>
    <div className="ad-filter">
      <div className="ad-switch" aria-label="Période des avis" role="group">
        {([7,30,90] as const).map(days=><button type="button" key={days} aria-pressed={days===period} onClick={()=>setPeriod(days)}>{days} j</button>)}
      </div>
      <select className="ad-input" aria-label="Type de création évaluée" value={selectedSurface} onChange={event=>{setSurface(event.target.value); setModel('');}}>
        <option value="">Tous les types</option>
        {surfaces.map(id=><option key={id} value={id}>{surfaceLabel(id)}</option>)}
      </select>
      <select className="ad-input" aria-label="Modèle évalué" value={selectedModel} onChange={event=>setModel(event.target.value)}>
        <option value="">Tous les modèles</option>
        {models.map(value=><option key={value} value={value}>{value}</option>)}
      </select>
      <button type="button" className="ad-button" disabled={!trend.total} onClick={()=>download(reviewHistoryCsv(trend.details))}><Download size={14}/>Exporter la sélection</button>
    </div>
    {trend.total ? <>
      <Summary total={trend.total} issues={trend.issues}/>
      <QualityTable rows={trend.rows} comparison={period!==90}/>
      {period!==90 && <p className="ar-note">L’évolution compare la part de réussites aux {period} jours précédents, en points. Le nombre entre parenthèses indique la taille de l’échantillon précédent.</p>}
      <ReportTimeline key={JSON.stringify([period,selectedSurface,selectedModel])} title="Avis enregistrés par jour"
        data={trend.points} labels={['Avis','À revoir']} zone="UTC" end={new Date(now).toISOString()}/>
    </> : <p className="ar-empty">Aucun avis enregistré sur cette période pour ces filtres.</p>}
    <p className="ar-note">Dates d’enregistrement des bilans en UTC. Une même création peut être évaluée dans plusieurs revues. Ces avis reflètent les créations examinées, sans mesurer la réussite technique du service.</p>
    <details className="ar-info"><summary>Gérer les bilans conservés sur ce navigateur ({records.length})</summary>
      <div className="qa-batches">
        {records.map(batch=><div key={batch.key}>
          <time dateTime={new Date(batch.savedAt).toISOString()}>{dateTime.format(batch.savedAt)} UTC</time>
          <span>{batch.rows.reduce((n,row)=>n+row.good+row.issue,0)} avis</span>
          <button type="button" className="ad-button" onClick={()=>setPending([batch.key])}><Trash2 size={13}/>Supprimer</button>
        </div>)}
      </div>
      <button className="ad-button" type="button" onClick={()=>setPending(records.map(record=>record.key))}>Effacer tout l’historique</button>
      {pending && <div role="alert" className="qa-confirm">
        <p>Supprimer {pending.length===1?'ce bilan':`ces ${pending.length} bilans`} de ce navigateur ?</p>
        <button className="ad-button" type="button" onClick={()=>setPending(null)}>Annuler</button>
        <button className="ad-button" type="button" onClick={()=>{onRemove(pending);setPending(null);}}>Confirmer la suppression</button>
      </div>}
    </details>
  </>;
}

export function ReviewHistory({history,quality,onClose}:Props) {
  const {marks,clear,savedKey,setSavedKey}=quality;
  const [selection,setSelection]=useState<ReturnType<typeof reviewSelection>>([]);
  const [showHistory,setShowHistory]=useState(!marks.size);
  const [clearing,setClearing]=useState(false);
  const [message,setMessage]=useState('');
  const saved=history.records.find(record=>record.key===savedKey);
  const batch=qualityBatch(marks,saved?.savedAt??history.now);
  const upToDate=Boolean(saved && serializeQuality(batch)===serializeQuality(saved));
  const persist=()=>{
    try {
      const key=storeReview(window.localStorage,qualityBatch(marks,Date.now()),saved?.key??null);
      setSavedKey(key);
      history.reload();
      setMessage(saved?'Le bilan a été mis à jour.':'Le bilan est conservé sur ce navigateur.');
    } catch { setMessage('Enregistrement impossible sur ce navigateur. Le CSV reste disponible.'); }
  };
  const remove=(keys:string[])=>{
    try {
      for(const key of keys) removeReview(window.localStorage,key);
      if(savedKey && keys.includes(savedKey)) setSavedKey(null);
      setMessage('Suppression effectuée.');
    } catch { setMessage('La suppression n’a pas pu être terminée.'); }
    history.reload();
  };
  if(selection.length) return <ReviewReplay entries={selection} quality={quality} onClose={onClose}
    onBack={()=>setSelection([])}/>;
  return <AdminDrawer wide title="Suivi qualité" subtitle="Modération · Avis manuels" onClose={onClose}>
    <div className="ar-report qa-report">
      <div className="ad-switch qa-modes" role="group" aria-label="Mes avis">
        <button type="button" aria-pressed={!showHistory} onClick={()=>{setShowHistory(false);setMessage('');}}>Revue ({marks.size})</button>
        <button type="button" aria-pressed={showHistory} onClick={()=>{setShowHistory(true);setMessage('');}}>Historique ({history.records.length})</button>
      </div>
      {message && <p role="status" className="ar-note">{message}</p>}
      {history.error && <p role="alert" className="ar-alert">Stockage local indisponible. Vos avis restent temporaires sur cette page.</p>}
      {showHistory ? <History records={history.records} now={history.now} onRemove={remove}/> : marks.size ? <>
        <Summary total={marks.size} issues={batch.rows.reduce((n,row)=>n+row.issue,0)}/>
        <QualityTable rows={qualitySummary(marks)} comparison={false} inspect={(row,mark,reason)=>{
          setMessage('');
          setSelection(reviewSelection(marks,row,mark,reason));
        }}/>
        <p className="ar-note">Clique sur un résultat ou un motif pour revoir les créations. Le dernier avis par création compte. Les avis temporaires disparaissent en quittant la page.</p>
        <div className="ad-filter">
          <button type="button" className="ad-button" data-primary disabled={upToDate || history.error} onClick={persist}>
            <Save size={14}/>{upToDate?'Bilan conservé':saved?'Mettre à jour ce bilan':'Conserver ce bilan'}
          </button>
          <button type="button" className="ad-button" onClick={()=>download(qualityCsv(marks,new Date()))}><Download size={14}/>Exporter le bilan CSV</button>
          <button type="button" className="ad-button" onClick={()=>setClearing(true)}>Nouvelle revue</button>
        </div>
        {clearing && <div className="qa-confirm" role="alert"><p>Terminer la revue actuelle ? Les avis non enregistrés seront perdus. Les bilans conservés resteront disponibles.</p>
          <button className="ad-button" type="button" onClick={()=>setClearing(false)}>Annuler</button>
          <button className="ad-button" type="button" onClick={()=>{clear();onClose();}}>Terminer la revue</button>
        </div>}
      </> : <p className="ar-empty">Dans l’aperçu d’une création, choisissez « Réussi » ou « À revoir » pour commencer une revue.</p>}
      <p className="ar-note">Seuls les totaux par modèle, type et motif sont conservés à votre demande. Aucun prompt, fichier ou identifiant client. Ces totaux restent sur ce navigateur pendant 90 jours. La prochaine ouverture de la modération efface les bilans expirés.</p>
    </div>
  </AdminDrawer>;
}
