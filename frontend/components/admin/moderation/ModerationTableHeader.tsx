'use client';

import { useId, useState } from 'react';
import { AudioLines, ChartNoAxesColumn, ClipboardCheck, ChevronDown, Film, Image, LayoutGrid, List, Search, X } from 'lucide-react';
import { BUCKET_OPTIONS, SURFACE_OPTIONS, TOOL_SURFACE_OPTIONS } from './moderation-table-utils';
import type { ModerationFilters } from '@/lib/admin/moderation-filters';
import type { ModerationBucket, ModerationSurface, ModerationViewMode } from './moderation-types';
import { ModerationModelReport } from './ModerationModelReport.client';

type ModerationStats = {
  total: number;
  publishedCount: number;
  legacyMismatchCount: number;
  notPublishedCount: number;
  seoWatchCount: number;
};

const icons = { video: Film, image: Image, audio: AudioLines };

export function ModerationTableHeader({
  bucket, embedded, isLoadingBucket, onLoadBucket, onSetViewMode, stats, surface, viewMode, filters, onQuality, marks,
}: {
  bucket: ModerationBucket;
  embedded: boolean;
  isLoadingBucket: boolean;
  onLoadBucket: (bucket: ModerationBucket, options?: { surface?: ModerationSurface; filters?: ModerationFilters }) => void;
  onSetViewMode: (viewMode: ModerationViewMode) => void;
  stats: ModerationStats;
  surface: ModerationSurface;
  viewMode: ModerationViewMode;
  filters?: ModerationFilters;
  onQuality?:()=>void;
  marks?:number;
}) {
  const [toolsExpanded, setToolsExpanded] = useState(false);
  const [report, setReport] = useState(false);
  const toolFiltersId = useId();
  const activeTool = TOOL_SURFACE_OPTIONS.find(option => option.id === surface);
  return (
    <header className="review-header">
      {!embedded ? <h1>Modération</h1> : null}
      <div className="review-tabs">
        {SURFACE_OPTIONS.map(option => {
          const Icon = icons[option.id];
          return <button type="button" key={option.id} aria-pressed={surface === option.id} disabled={isLoadingBucket}
            onClick={() => { setToolsExpanded(false); onLoadBucket(bucket, { surface: option.id }); }}>
            <Icon size={16}/>{option.label}
          </button>;
        })}
        <button type="button" aria-expanded={toolsExpanded} aria-controls={toolFiltersId} aria-pressed={Boolean(activeTool)}
          onClick={() => setToolsExpanded(!toolsExpanded)}>Outils<ChevronDown size={14}/></button>
        {activeTool && !toolsExpanded ? <span>{activeTool.label}</span> : null}
        <button type="button" aria-expanded={report} className="ml-auto" onClick={() => setReport(!report)}>
          <ChartNoAxesColumn size={15}/>Bilan par modèle
        </button>
        {onQuality && <button type="button" aria-haspopup="dialog" onClick={onQuality}>
          <ClipboardCheck size={15}/>{marks ? 'Mon bilan · '+marks+' avis' : 'Suivi qualité'}
        </button>}
      </div>
      {toolsExpanded ? <div id={toolFiltersId} role="group" aria-label="Outils" className="review-tools">
        {TOOL_SURFACE_OPTIONS.map(option => <button type="button" key={option.id} disabled={isLoadingBucket}
          onClick={() => onLoadBucket(bucket, { surface: option.id })} aria-pressed={surface === option.id}>{option.label}</button>)}
      </div> : null}
      {report ? <ModerationModelReport surface={surface} key={surface} disabled={isLoadingBucket} onView={(engineId, days) => {
        onLoadBucket('all', { filters: { queryText: '', engineId, days } });
        setReport(false);
        onSetViewMode('wall');
      }}/> : null}
      <div className="review-filters">
        <div className="review-segment">
          {BUCKET_OPTIONS.map(option => <button key={option.id} type="button" disabled={isLoadingBucket} aria-pressed={bucket === option.id}
            onClick={() => onLoadBucket(option.id)}>{option.label}</button>)}
        </div>
        {filters ? <>
          <form key={filters.queryText} role="search" onSubmit={event => {
            event.preventDefault();
            onLoadBucket(bucket, { filters: { ...filters, queryText: String(new FormData(event.currentTarget).get('q') ?? '').trim() } });
          }}>
            <button type="submit" disabled={isLoadingBucket} aria-label="Rechercher"><Search size={15}/></button>
            <input type="search" name="q" maxLength={160} aria-label="Rechercher une création" placeholder="Modèle, prompt, ID"
              defaultValue={filters.queryText} disabled={isLoadingBucket}/>
          </form>
          <select aria-label="Période des créations" value={filters.days} disabled={isLoadingBucket}
            onChange={event => onLoadBucket(bucket, { filters: { ...filters, days: Number(event.target.value) } })}>
            <option value="0">Toute période</option><option value="1">24 h</option><option value="7">7 jours</option><option value="30">30 jours</option>
          </select>
        </> : null}
        <span className="ml-auto" role="status">{isLoadingBucket ? 'Chargement…' : `${stats.total} chargée${stats.total === 1 ? '' : 's'}`}</span>
        <div className="review-segment">
          <button type="button" onClick={() => onSetViewMode('wall')} aria-label="Lecteur et grille" aria-pressed={viewMode === 'wall'}><LayoutGrid size={15}/></button>
          <button type="button" onClick={() => onSetViewMode('table')} aria-label="Tableau" aria-pressed={viewMode === 'table'}><List size={16}/></button>
        </div>
      </div>
      {filters && (filters.engineId || filters.queryText) ? <div className="review-tools">
        {filters.engineId ? <button type="button" disabled={isLoadingBucket} onClick={() => onLoadBucket(bucket, { filters: { ...filters, engineId: '' } })}>
          {filters.engineId} <X size={12}/></button> : null}
        {filters.queryText ? <button type="button" disabled={isLoadingBucket} onClick={() => onLoadBucket(bucket, { filters: { ...filters, queryText: '' } })}>
          {filters.queryText} <X size={12}/></button> : null}
      </div> : null}
      {stats.legacyMismatchCount > 0 ? <p className="review-issue">{stats.legacyMismatchCount} écarts de visibilité dans la sélection chargée.</p> : null}
    </header>
  );
}
