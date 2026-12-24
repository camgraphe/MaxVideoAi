/* eslint-disable @next/next/no-img-element */
'use client';
import {
  getStoryboardVideoTarget, storyboardPreset, supportsStoryboardResolution, storyboardDurationRange, supportsStoryboardDuration,
  STORYBOARD_DESTINATIONS, STORYBOARD_OPENING_DESTINATION, type StoryboardPreset, type StoryboardVideoTarget,
} from '@/lib/storyboard-destinations';
import type { StoryboardOpeningCrop } from '@/lib/storyboard-opening';
import type { StoryboardCopy } from '../_lib/storyboard-workspace-copy';
import type { StoryboardGeneratedImage } from '../_lib/storyboard-kling-first-frame-storage';
import type { StoryboardVideoCut } from '../_lib/storyboard-cut';
import type { useStoryboardReview } from '../_hooks/useStoryboardReview';
import s from './storyboard-desk.module.css';

export type DestinationProps = {
  copy: StoryboardCopy;
  cut: StoryboardVideoCut;
  review: ReturnType<typeof useStoryboardReview>;
  canUseOpeningOnly: boolean;
  crop?: StoryboardOpeningCrop;
  opening: StoryboardGeneratedImage | null;
  onAudio: (value: boolean) => void;
  onDestination: (id: StoryboardPreset) => void;
  onDuration: (seconds: number) => void;
};

const families = Array.from(new Set(STORYBOARD_DESTINATIONS.map(entry => entry.family)));

export function StoryboardModelPicker({ copy, cut, review, canUseOpeningOnly, onDestination, waiting, scene, exporting }:
  DestinationProps & { waiting?: boolean; scene?: boolean; exporting?: boolean }) {
  const seconds = cut.savedScript.cuts.at(-1)!;
  const limited = STORYBOARD_DESTINATIONS.some(model => !supportsStoryboardDuration(model.id, seconds));
  function option(model: StoryboardVideoTarget) {
    const allowed = supportsStoryboardDuration(model.id, seconds);
    const { min, max } = storyboardDurationRange(model.id);
    return <option key={model.id} value={model.id} disabled={!allowed}>
      {model.label}{!allowed && ` · ${min}–${max} s`}
    </option>;
  }
  const current = getStoryboardVideoTarget(cut.target);
  return <label className={scene ? s.modelChip : s.group}>
    <span className={scene ? "sr-only" : s.heading}><strong>{copy.modelStepTitle}</strong></span>
    <select value={cut.target} disabled={waiting} aria-label={copy.modelStepTitle}
      data-storyboard-model onChange={event => {
        const selected = event.currentTarget.value;
        const single = selected === STORYBOARD_OPENING_DESTINATION.id;
        const desired = single ? STORYBOARD_OPENING_DESTINATION.id : storyboardPreset(selected);
        if (!desired || !supportsStoryboardDuration(desired, seconds) || (single && !canUseOpeningOnly)) return;
        review.change({ openingOnly: single });
        if (desired !== STORYBOARD_OPENING_DESTINATION.id) onDestination(desired);
      }}>
      <option value="universal">{scene ? copy.chooseModelLater : copy.chooseLater}</option>
      {families.map(family => <optgroup key={family} label={family}>
        {STORYBOARD_DESTINATIONS.filter(entry => entry.family === family).map(option)}
      </optgroup>)}
      {canUseOpeningOnly && <optgroup label={copy.openingOnly}>{option(STORYBOARD_OPENING_DESTINATION)}</optgroup>}
    </select>
    {exporting && !current && <span className={s.help}>{copy.chooseToSend}</span>}
    {limited && !scene && <span className={s.help}>{copy.modelRange}</span>}
  </label>;
}

export function StoryboardDestination(props: DestinationProps & { waiting?: boolean; exporting?: boolean }) {
  const { copy, cut, review, opening, crop, onAudio, waiting } = props;
  const { target, firstOnly, nativeSound, generateAudio } = cut;
  const resolutions = getStoryboardVideoTarget(target)?.resolutions;
  return <>
    <div className={resolutions ? s.videoSettings : undefined}>
      <StoryboardModelPicker {...props}/>
      {resolutions && <label className={s.group}>
        <strong>{copy.videoResolution}</strong>
        <select value={cut.resolution} disabled={waiting || resolutions.length === 1} onChange={event => {
          const resolution = event.currentTarget.value;
          if (supportsStoryboardResolution(target, resolution)) review.change({ resolution });
        }}>
          {resolutions.map(value => <option value={value} key={value}>{value === '4k' ? '4K' : value}</option>)}
        </select>
      </label>}
    </div>
    {!resolutions && !props.exporting && <p className={s.help}>{copy.modelPromptOnly}</p>}
    {firstOnly && crop && <p className={s.help}>
      {copy.openingCropHelp} {crop.enlarged && copy.openingBigger}
    </p>}
    {firstOnly && opening && <div className={s.check}>
      <img src={opening.thumbUrl ?? opening.url} alt={copy.klingFirstFrameTitle} className="h-14 w-20 shrink-0 rounded-md object-cover"/>
      {copy.openingOnlyHelp}
    </div>}
    {resolutions && (nativeSound ? <p className={s.help}>{copy.nativeAudio}</p> : <div>
      <label className={s.check}><input type="checkbox" checked={!!generateAudio}
        onChange={e => onAudio(e.currentTarget.checked)} />{copy.generateAudio}</label>
      {!generateAudio && cut.includesSound && <p className={s.help}>{copy.audioMuted}</p>}
    </div>)}
  </>;
}
