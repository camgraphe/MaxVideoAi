/* eslint-disable @next/next/no-img-element */
'use client';
import { getStoryboardDestination, getStoryboardVideoTarget, supportsStoryboardResolution, STORYBOARD_DESTINATIONS, STORYBOARD_OPENING_DESTINATION, type StoryboardDestinationId } from '@/lib/storyboard-destinations';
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
  onDestination: (id: StoryboardDestinationId) => void;
};

const families = Array.from(new Set(STORYBOARD_DESTINATIONS.map(entry => entry.family)));
export function StoryboardDestination({ copy, cut, review, opening, crop, canUseOpeningOnly, onDestination, onAudio, waiting }:
  DestinationProps & { waiting?: boolean }) {
  const { target, attached, firstOnly, nativeSound, generateAudio } = cut;
  const resolutions = getStoryboardVideoTarget(target)!.resolutions;
  return <>
    <div className={s.videoSettings}>
      <label className={s.group}>
        <strong>{copy.modelStepTitle}</strong>
        <select value={target} disabled={waiting} onChange={event => {
          const selected = event.currentTarget.value;
          const single = selected === STORYBOARD_OPENING_DESTINATION.id;
          review.change({ openingOnly: single });
          const next = getStoryboardDestination(selected);
          if (next) onDestination(next.id);
        }}>
          {families.map(family => <optgroup key={family} label={family}>
            {STORYBOARD_DESTINATIONS.filter(entry => entry.family === family).map(({ id, label }) => (
              <option key={id} value={id}>{label}</option>
            ))}
          </optgroup>)}
          {canUseOpeningOnly && <optgroup label={copy.openingOnly}>
            <option value={STORYBOARD_OPENING_DESTINATION.id}>{STORYBOARD_OPENING_DESTINATION.label}</option>
          </optgroup>}
        </select>
      </label>
      <label className={s.group}>
        <strong>{copy.videoResolution}</strong>
        <select value={cut.resolution} disabled={waiting || resolutions.length === 1} onChange={event => {
          const resolution = event.currentTarget.value;
          if (supportsStoryboardResolution(target, resolution)) review.change({ resolution });
        }}>
          {resolutions.map(value => <option value={value} key={value}>{value === '4k' ? '4K' : value}</option>)}
        </select>
      </label>
    </div>
      {firstOnly && crop && <p className={s.help}>
        {copy.openingCropHelp} {crop.enlarged && copy.openingBigger}
      </p>}
      {cut.opening && opening && <label className={s.check}>
        {!firstOnly && <input type="checkbox" checked={attached} onChange={e => review.change({ useOpening: e.currentTarget.checked })}/>}
        <img src={opening.thumbUrl ?? opening.url} alt={copy.klingFirstFrameTitle} className="h-14 w-20 shrink-0 rounded-md object-cover"/>
        {firstOnly ? copy.openingOnlyHelp : copy.useOpening}
      </label>}
      {nativeSound ? <p className={s.help}>{copy.nativeAudio}</p> : <div>
        <label className={s.check}><input type="checkbox" checked={!!generateAudio}
          onChange={e => onAudio(e.currentTarget.checked)} />{copy.generateAudio}</label>
        {!generateAudio && cut.includesSound && <p className={s.help}>{copy.audioMuted}</p>}
      </div>}
  </>;
}
