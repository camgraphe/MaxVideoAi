import { getModelExamplesUiCopy } from '../_lib/model-page-examples-ui-copy';
import { CinematicArrow } from './ModelCinematicMarks';
import type { CinematicPresentation } from '../_lib/model-page-cinematic-data';
import { ModelCinematicPrompt, ModelCinematicProofPrompt } from './ModelCinematicAsset';

/** Keep the opening visual's original prompt attached to that visual. */
export function ModelCinematicOverview({ presentation }: { presentation: CinematicPresentation }) {
  const { content, hero, ui, examples } = presentation;
  if (!hero) return null;
  const renderLabel = getModelExamplesUiCopy(presentation.locale).renderLabel;
  if (hero.videoCreation || (hero.editorialReview && hero.video)) return <div className="cinema-hero-evidence" title={ui.heroPrompt}>
    <ModelCinematicProofPrompt asset={hero} ui={ui} triggerLabel={ui.heroPrompt} renderLabel={renderLabel} />
  </div>;
  return <div className="cinema-hero-evidence" title={ui.heroPrompt}>
    {presentation.imageBriefs || content.mobileCopyFirst ? <p className="cinema-hero-native-caption">{hero.metadataLabel}</p> : null}
    <ModelCinematicPrompt asset={hero} ui={ui} label={ui.heroPrompt}>
      <p>{examples.provenance}</p>
      {content.overview ? <a className="cinema-overview-source" href={content.overview.source.href} target="_blank" rel="noopener noreferrer">{content.overview.source.label}<CinematicArrow direction="external" /></a> : null}
    </ModelCinematicPrompt>
  </div>;
}
