import type { CinematicPresentation } from '../_lib/model-page-cinematic-data';
import { cinematicWorkflowHref } from '../_lib/model-page-workflow-proofs';
import { ModelCinematicCapabilities } from './ModelCinematicCapabilities.client';
import { ModelCinematicCreateLayout } from './ModelCinematicCreateLayout';
import { ModelCinematicFilm } from './ModelCinematicFilm.client';
import { ModelCinematicVideoPrompt } from './ModelCinematicVideoPrompt.client';
import { ModelCinematicShotBreakdown } from './ModelCinematicShotBreakdown';

export function ModelCinematicCreateSection({ presentation, workspaceHref }: { presentation: CinematicPresentation; workspaceHref: string }) {
  const { createFilm: film, createBreakdown, content, capabilities, examples, ui } = presentation;
  if (!film) return null;
  return <section id="examples" className="cinema-workflow-proofs" aria-label={examples.title ?? content.examplesLabel}>
    <ModelCinematicCreateLayout title={film.title} eyebrow={film.eyebrow} body={film.body} credit={film.metadata}
      filmId={`proof-${film.id}`} action={{ href: cinematicWorkflowHref(workspaceHref, 'create'), label: content.primaryLabel }}
      film={<ModelCinematicFilm video={film.video} poster={film.poster} title={film.title} ui={ui}
        unoptimizedPoster={film.preview} playLabel={film.soundLabel} hasAudio={film.audio} />}
      prompt={film.prompt ? <ModelCinematicVideoPrompt title={film.title} prompt={film.prompt} note={film.metadata}
        imageDetailsLabel={ui.sourcePrompt} promptLanguage="en" creation={film.creation} triggerLabel={ui.prompt} ui={ui} /> : null}>
      {createBreakdown ? <ModelCinematicShotBreakdown copy={createBreakdown.copy} frames={createBreakdown.frames} /> : null}
      {capabilities ? <ModelCinematicCapabilities copy={capabilities} ui={ui} /> : null}
    </ModelCinematicCreateLayout>
  </section>;
}
