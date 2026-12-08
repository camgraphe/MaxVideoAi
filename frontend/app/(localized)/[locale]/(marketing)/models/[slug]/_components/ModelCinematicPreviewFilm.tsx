import type { CinematicPresentation } from '../_lib/model-page-cinematic-data';
import { ModelCinematicFilm } from './ModelCinematicFilm.client';
import { ModelCinematicVideoPrompt } from './ModelCinematicVideoPrompt.client';

export function ModelCinematicPreviewFilm({ film, ui }: {
  film: NonNullable<CinematicPresentation['previewFilm']>;
  ui: CinematicPresentation['ui'];
}) {
  return (
    <article id={`proof-${film.id}`} aria-labelledby={`cinema-${film.id}`} className="cinema-panel cinema-panel--feature cinema-panel--opening">
      <div className="cinema-wrap cinema-panel-inner">
        <header className="cinema-panel-heading">
          <div>
            <p className="cinema-eyebrow">{film.eyebrow}</p>
            <h2 id={`cinema-${film.id}`}>{film.title}</h2>
          </div>
          <p>{film.body}</p>
        </header>
        <div className="cinema-panel-media">
          <ModelCinematicFilm video={film.video} poster={film.poster} title={film.title} ui={ui} mask="frame"
            playLabel={film.soundLabel} unoptimizedPoster />
        </div>
        <div className="cinema-panel-note">
          <p>{film.metadata}</p>
          {film.prompt ? <ModelCinematicVideoPrompt title={film.title} prompt={film.prompt} note={film.metadata}
            imageDetailsLabel={ui.sourcePrompt} promptLanguage="en" ui={ui} /> : null}
        </div>
      </div>
    </article>
  );
}
