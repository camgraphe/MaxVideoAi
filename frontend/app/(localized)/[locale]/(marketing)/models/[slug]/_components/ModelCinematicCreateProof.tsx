import { ModelCinematicFilm } from './ModelCinematicFilm.client';
import type { CinematicVideoMedia } from '../_lib/model-page-cinematic-media';
import { Link } from '@/i18n/navigation';
import type { CinematicAsset, CinematicPresentation } from '../_lib/model-page-cinematic-data';
import { cinematicWorkflowHref, cinematicVideoPromptLinks } from '../_lib/model-page-workflow-proofs';
import { CinematicArrow } from './ModelCinematicMarks';
import { ModelCinematicVideoPrompt } from './ModelCinematicVideoPrompt.client';
import { ModelCinematicWorkflowFocus } from './ModelCinematicWorkflowFocus';
import { ModelCinematicCapabilities } from './ModelCinematicCapabilities.client';
import { ModelCinematicShotBreakdown } from './ModelCinematicShotBreakdown';
import { ModelCinematicCreateLayout } from './ModelCinematicCreateLayout';

type Workflows = NonNullable<CinematicPresentation['content']['workflows']>;
type Panel = CinematicPresentation['examples']['panels'][number];

/** Actual reviewed film in the approved editorial composition. */
export function ModelCinematicCreateProof({ item, panel, asset, focusAsset, workflows, ui, workspaceHref, promptBaseHref, media, capabilities }: {
  item: Workflows['items'][number]; panel: Panel; asset: CinematicAsset; focusAsset?: CinematicAsset;
  workflows: Workflows; ui: CinematicPresentation['ui']; workspaceHref: string; promptBaseHref: string;
  media: CinematicVideoMedia;
  capabilities?: CinematicPresentation['capabilities'];
}) {
  const actionHref = item.createMode
    ? cinematicWorkflowHref(asset.videoCreation?.href ?? workspaceHref, 'create', item.createMode)
    : cinematicWorkflowHref(workspaceHref, 'create');
  return <ModelCinematicCreateLayout title={panel.title} eyebrow={panel.eyebrow} body={panel.body} facts={item.compactFacts}
    action={{ href: actionHref, label: item.action }} caption={item.inspect}
    film={<ModelCinematicFilm video={media.create.src} poster={media.create.poster} title={asset.title} ui={ui} />}
    credit={asset.watchHref ? <Link href={asset.watchHref} prefetch={false} className="cinema-watch-title">{item.proofLabel}<CinematicArrow /></Link> : item.proofLabel}
    prompt={<ModelCinematicVideoPrompt title={panel.title} prompt={item.prompt} note={item.proofNote ?? workflows.promptNote} imageDetailsLabel={workflows.imageDetailsLabel} ui={{ ...ui, videoPrompt: ui.prompt }} asset={asset.videoCreation ? undefined : asset} triggerLabel={item.promptLabel} creation={asset.videoCreation ?? cinematicVideoPromptLinks(promptBaseHref, item.id)}
      details={<div key="settings" className="cinema-create-settings"><dl className="cinema-workflow-limits" aria-label={workflows.limitsLabel}>{item.limits.map(limit => <div key={limit.label}><dt>{limit.label}</dt><dd>{limit.value}</dd></div>)}</dl><p>{panel.note}</p></div>} />}>
      {item.shotBreakdown && media.createStills ? <ModelCinematicShotBreakdown copy={item.shotBreakdown} frames={media.createStills} /> : null}
      {item.focus && focusAsset ? <ModelCinematicWorkflowFocus focus={item.focus} ui={ui} workspaceHref={promptBaseHref} media={media.focuses[item.focus.id]} /> : null}
      {capabilities ? <ModelCinematicCapabilities copy={capabilities} ui={ui} /> : null}
  </ModelCinematicCreateLayout>;
}
