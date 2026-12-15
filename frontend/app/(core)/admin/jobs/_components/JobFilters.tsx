import Link from 'next/link';
import { RotateCcw } from 'lucide-react';
import { OUTCOME_OPTIONS, STATUS_OPTIONS, type UiFilters } from '../_lib/admin-jobs-helpers';

const surfaces=[['video','Vidéos'],['image','Images'],['audio','Audio'],['character','Personnages'],['angle','Angles'],
  ['storyboard','Storyboards'],['upscale','Agrandissements'],['background-removal','Détourages'],['tool','Outils']];

export function JobFilters({filters}:{filters:UiFilters}) {
  const advanced=!!(filters.userId||filters.outcome==='unknown'||filters.from||filters.to);
  return <form method="get" action="/admin/jobs" className="ad-job-filters">
    <div className="ad-filter">
      <input className="ad-input" name="jobId" aria-label="Identifiant de génération" defaultValue={filters.jobId} placeholder="ID ou référence fournisseur"/>
      <input className="ad-input" name="engineId" aria-label="Modèle" defaultValue={filters.engineId} placeholder="Modèle ou ID"/>
      <select className="ad-input" name="surface" defaultValue={filters.surface} aria-label="Type de média">
        <option value="">Tous les médias</option>
        {surfaces.map(([id,label])=><option key={id} value={id}>{label}</option>)}
        {filters.surface && !surfaces.some(([id])=>id===filters.surface) && <option value={filters.surface}>{filters.surface}</option>}
      </select>
      <select className="ad-input" name="status" defaultValue={filters.status} aria-label="État technique">
        {STATUS_OPTIONS.map(({value,label})=><option key={value} value={value}>{label}</option>)}
        {filters.status&&!STATUS_OPTIONS.some(item=>item.value===filters.status)&&<option value={filters.status}>{filters.status}</option>}
      </select>
      <button className="ad-button" data-primary type="submit">Filtrer</button>
      <Link prefetch={false} href="/admin/jobs" aria-label="Réinitialiser" title="Réinitialiser" className="ad-text-link ad-job-reset text-xs"><RotateCcw size={15}/><span>Réinitialiser</span></Link>
    </div>
    <details open={advanced}>
      <summary>Compte, résultat et dates{advanced?' · actifs':''}</summary>
      <div className="ad-filter mt-2">
        <input aria-label="Identifiant du compte" name="userId" defaultValue={filters.userId} className="ad-input" placeholder="ID du compte"/>
        <select className="ad-input" name="outcome" defaultValue={filters.outcome} aria-label="Résultat">
          {OUTCOME_OPTIONS.map(({value,label})=><option key={value} value={value}>{label}</option>)}
        </select>
        {([['from','Du'],['to','Au']] as const).map(([field,label])=>{
          const date=filters[field];
          return <label key={field}>{label} <input className="ad-input" type={date.includes('T')?'text':'date'} name={field} defaultValue={date}/></label>;
        })}
        <span>Madrid · jours inclus</span>
      </div>
    </details>
  </form>;
}
