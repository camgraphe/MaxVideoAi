import type { ReactNode } from 'react';
import Link from 'next/link';
import { RotateCcw, ChevronLeft, ChevronRight } from 'lucide-react';
import { attemptHref, resultFilters, routingFilters, type RoutingSearch } from '../_lib/routing-filters';
import { recentRoutingJobs } from '../_lib/routing-data';
import { RoutingRows } from './RoutingRows.client';

export async function RoutingRegister({params,heading}:{params:RoutingSearch;heading:ReactNode}) {
  const filters = routingFilters(params);
  const page = filters.invalid ? null : await recentRoutingJobs(filters).catch(error=>{
    console.error('[admin/routing] attempts unavailable',error instanceof Error ? error.name : 'error');
    return null;
  });
  const first = attemptHref(filters);
  const key = attemptHref(filters,filters.cursor);
  const expanded=!!(filters.engine||filters.scope||filters.from||filters.to||!filters.internal);
  return <div className="ad-register ad-jobs">
    {heading}
    <form action="/admin/routing" method="get" key={key} className="ad-job-filters">
      <input type="hidden" name="view" value="attempts" />
      <div className="ad-filter">
        <input className="ad-input" type="search" name="q" maxLength={160} defaultValue={filters.q}
          placeholder="Génération, modèle ou fournisseur" aria-label="Génération, modèle ou fournisseur"/>
        <select name="status" defaultValue={filters.status} className="ad-input" aria-label="Résultat">
          {resultFilters.map(([id,label])=><option key={id} value={id}>{label}</option>)}
        </select>
        <button type="submit" className="ad-button" data-primary>Filtrer</button>
        <Link prefetch={false} className="ad-icon" href="/admin/routing" title="Réinitialiser" aria-label="Réinitialiser"><RotateCcw size={14}/></Link>
      </div>
      <details open={expanded}>
        <summary>Période, modèle exact et comptes · {filters.internal?'comptes internes inclus':'hors comptes internes'}</summary>
        <div className="ad-filter mt-2">
          <input type="text" name="engine" maxLength={120} defaultValue={filters.engine} className="ad-input"
            placeholder="ID du modèle" aria-label="ID exact du modèle" />
          <label>Du <input type="date" name="from" defaultValue={filters.from} className="ad-input"/></label>
          <label>au <input type="date" name="to" defaultValue={filters.to} className="ad-input"/> UTC</label>
          <select name="scope" defaultValue={filters.scope} className="ad-input" aria-label="Périmètre des modèles">
            <option value="">Tous les modèles vidéo</option>
            <option value="tracked">Rapport fournisseurs</option>
          </select>
          <select name="internal" defaultValue={filters.internal?'1':'0'} className="ad-input" aria-label="Comptes">
            <option value="1">Tous les comptes</option><option value="0">Hors comptes internes</option>
          </select>
        </div>
      </details>
    </form>
    {!page ? <p className="ar-alert" role="alert">{filters.invalid?'Vérifiez les dates de création.':'Historique du routage indisponible.'}</p> :
      !page.jobs.length ? <div className="ad-grid-empty">Aucune génération à afficher.
        <Link prefetch={false} href={filters.cursor?first:'/admin/routing'}>{filters.cursor?'Première page':'Retirer les filtres'}</Link>
      </div> : <>
        <RoutingRows jobs={page.jobs} key={key}/>
        <nav className="ad-pager" aria-label="Pages des tentatives">
          <span>{page.jobs.length} génération{page.jobs.length>1?'s':''} sur cette page</span>
          <div>
            {page.previous && <Link prefetch={false} className="ad-button" href={first}>Début</Link>}
            {page.previous && <Link prefetch={false} className="ad-button" href={attemptHref(filters,page.previous)}><ChevronLeft size={14}/>Précédente</Link>}
            {page.next && <Link prefetch={false} className="ad-button" href={attemptHref(filters,page.next)}>Suivante<ChevronRight size={14}/></Link>}
          </div>
        </nav>
      </>}
  </div>;
}
