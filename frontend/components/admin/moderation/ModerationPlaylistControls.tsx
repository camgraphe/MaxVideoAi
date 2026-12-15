import { useId, useState } from 'react';
import { ArrowUpToLine, ArrowDownToLine, ArrowUpRight, X } from 'lucide-react';
import { searchText } from '@/lib/admin/navigation';
import type { ModerationVideo, PlaylistOption, PlaylistTag } from './moderation-types';

type PlaylistState = { loading: boolean; message: string | null; error: string | null };
type Props = {
  assignedPlaylists: PlaylistTag[];
  compact?: boolean;
  emphasizeAssigned?: boolean;
  enabled?: boolean;
  isLoadingPlaylists: boolean;
  starter?: 'image' | 'audio';
  fetchError?: string | null;
  onRetry?: () => void;
  onAssign: (video: ModerationVideo, playlistId: string, placement: 'first' | 'last') => void;
  onRemove: (video: ModerationVideo, playlistId: string) => void;
  orderedPlaylists: PlaylistOption[];
  playlistState?: PlaylistState;
  video: ModerationVideo;
};

const editorHref = (video: ModerationVideo, id: string) =>
  '/admin/playlists?' + new URLSearchParams({ playlistId: id, videoId: video.id });

export function ModerationPlaylistControls({
  assignedPlaylists, compact = false, emphasizeAssigned, enabled = true, isLoadingPlaylists,
  onAssign, onRemove, orderedPlaylists, playlistState, video, fetchError, onRetry, starter,
}: Props) {
  const generatedPlaylistSelectId = useId();
  const [chosen, setChosen] = useState('');
  const [query, setQuery] = useState('');
  if (!enabled) return null;

  const playlistSelectId = `moderation-playlist-${generatedPlaylistSelectId}`;
  const disabled = isLoadingPlaylists || playlistState?.loading;
  const matches = orderedPlaylists.filter(page => {
    const words = searchText([page.name, page.slug, page.path].join(' '));
    return searchText(query).split(/\s+/).every(word => words.includes(word));
  });
  const selected = matches.find(page => page.id === chosen) ?? (matches.length === 1 ? matches[0] : null);
  const already = assignedPlaylists.some(entry => entry.id === selected?.id);
  const place = (where: 'first' | 'last') => {
    if (!selected || already || disabled || !video.isPublishedOnSite) return;
    if (window.confirm(`Ajouter cette création ${where === 'first' ? 'au début' : 'à la fin'} de « ${selected.name} » ?`)) {
      onAssign(video, selected.id, where);
    }
  };

  return <div className="review-placement" data-highlight={emphasizeAssigned || undefined}>
    {assignedPlaylists.length > 0 && <div className="review-assigned">
      {assignedPlaylists.map(item => {
        const page = orderedPlaylists.find(entry => entry.id === item.id);
        return page?.supportsCuration ? <a key={item.id} href={editorHref(video, item.id)} target="_blank" rel="noopener">
          {page.name} <ArrowUpRight size={13}/>
        </a> : <span key={item.id}>
          {page?.name || item.name}
          {page && <button type="button" aria-label={`Retirer de ${page.name}`} disabled={disabled}
            onClick={() => { if (window.confirm(`Retirer cette création de « ${page.name} » ?`)) onRemove(video, item.id); }}>
            <X size={14}/>
          </button>}
        </span>;
      })}
    </div>}
    {fetchError ? <div role="alert" className="review-issue">
      {fetchError} <button type="button" className="ad-button" onClick={onRetry}>Réessayer</button>
    </div> : !video.isPublishedOnSite ? <p>La création doit être publique pour intégrer une page.</p> :
      video.starterCompatible === false ? <p>
        L’application exige un fichier public permanent pour ses exemples. Ce média reste consultable ici.
      </p> :
      !orderedPlaylists.length && !isLoadingPlaylists ?
        <a href={starter ? '/admin/playlists?starter=' + starter : '/admin/playlists'} target="_blank" rel="noopener">Configurer une sélection dans Pages exemples</a> : <>
        <label htmlFor={playlistSelectId} className={compact ? 'sr-only' : 'font-medium'}>Choisir la page</label>
        {orderedPlaylists.length > 8 ? <input className="ad-input" type="search" value={query} disabled={disabled}
          aria-label="Filtrer les pages" placeholder="Modèle, famille ou adresse"
          onChange={event => { setChosen(''); setQuery(event.target.value); }}/> : null}
        <select id={playlistSelectId} className="ad-input" value={selected?.id ?? ''}
          disabled={disabled || !matches.length} onChange={event => setChosen(event.target.value)}>
          <option value="">{isLoadingPlaylists ? 'Chargement…' : matches.length ? 'Sélectionner une page' : 'Aucune page trouvée'}</option>
          {matches.map(page => <option key={page.id} value={page.id}>
            {page.name}{page.path ? ` · ${page.path}` : ''}
          </option>)}
        </select>
        {starter && selected && !already && <small>L’application remplace ses exemples intégrés dès le premier ajout compatible.</small>}
        {selected?.supportsCuration ? <>
          <a className="ad-button" href={editorHref(video, selected.id)} target="_blank" rel="noopener">
            {already ? 'Vérifier sa position' : 'Choisir l’emplacement'} <ArrowUpRight size={14}/>
          </a>
          <small>L’aperçu s’ouvre dans un autre onglet. La page change après enregistrement.</small>
        </> : selected && !already ? <div className="review-place-actions">
          <button type="button" className="ad-button" disabled={disabled} onClick={() => place('first')}>
            <ArrowUpToLine size={14}/>Au début
          </button>
          <button type="button" className="ad-button" disabled={disabled} onClick={() => place('last')}>
            <ArrowDownToLine size={14}/>À la fin
          </button>
        </div> : null}
      </>}
    {playlistState?.message && <p role="status" className="text-success">{playlistState.message}</p>}
    {playlistState?.error && <p role="alert" className="text-error">{playlistState.error}</p>}
  </div>;
}
