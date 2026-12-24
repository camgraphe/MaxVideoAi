'use client';
import { Minus, Plus, RectangleHorizontal, RectangleVertical } from 'lucide-react';
import { storyboardDurationRange } from '@/lib/storyboard-destinations';
import { getStoryboardLengthPreset, STORYBOARD_LENGTH_PRESETS, STORYBOARD_ORIENTATION_OPTIONS } from '../_lib/storyboard-templates';
import type { DestinationProps } from './StoryboardDestination.client';
import type { StoryboardBuilderPanelProps } from './StoryboardBuilderPanel';
import type { StoryboardCopy } from '../_lib/storyboard-workspace-copy';
import v from './storyboard-scene.module.css';

function Stepper({ label, picker, decrease, increase, options, value, onChange, unit = '' }: {
  label: string; picker: string; decrease: string; increase: string;
  options: number[]; value: number; onChange: (value: number) => void; unit?: string;
}) {
  const index = options.indexOf(value);
  return <div className={v.choice} role="group" aria-label={label}>
    <strong>{label}</strong>
    <div className={v.stepper}>
      <button type="button" aria-label={decrease} title={decrease}
        disabled={index <= 0} onClick={() => onChange(options[index - 1])}><Minus size={15}/></button>
      <select aria-label={picker} title={picker} value={value}
        onChange={event => onChange(Number(event.currentTarget.value))}>
        {options.map(n => <option value={n} key={n}>{n}{unit}</option>)}
      </select>
      <button type="button" aria-label={increase} title={increase}
        disabled={index < 0 || index === options.length - 1} onClick={() => onChange(options[index + 1])}><Plus size={15}/></button>
    </div>
  </div>;
}

export function BoardDuration({ copy, cut, onDuration }: Pick<DestinationProps, 'copy' | 'cut' | 'onDuration'>) {
  const { min, max } = storyboardDurationRange(cut.target);
  return <Stepper label={copy.durationLabel} picker={copy.totalTiming} decrease={copy.minusSecond} increase={copy.plusSecond}
    value={cut.savedScript.cuts.at(-1)!} options={Array.from({ length: max - min + 1 }, (_, i) => min + i)}
    unit=" s" onChange={onDuration}/>;
}

function ShotCount({ output, copy }: { copy: StoryboardCopy; output: StoryboardBuilderPanelProps['output'] }) {
  return <Stepper label={copy.shotsTab} picker={copy.framesSelector} decrease={copy.minusShots} increase={copy.plusShots}
    options={STORYBOARD_LENGTH_PRESETS.map(preset => preset.frameCount)}
    value={getStoryboardLengthPreset(output.lengthPresetId).frameCount}
    onChange={n => {
      const match = STORYBOARD_LENGTH_PRESETS.find(preset => preset.frameCount === n);
      if (match) output.onLengthPresetSelect(match.id);
    }}/>;
}

export function StoryboardSceneSettings({ destination, output, fixedCount }: {
  destination: DestinationProps; fixedCount?: boolean; output?: StoryboardBuilderPanelProps['output'];
}) {
  const { copy, cut } = destination;
  return <div className={v.settings} data-scene-controls role="group" aria-label={copy.miloControls}>
    <BoardDuration {...destination}/>
    {output && !fixedCount ? <ShotCount output={output} copy={copy}/> :
      <span className={v.fixed}>{cut.savedScript.cuts.length - 1} {copy.framesLabel}</span>}
    {output && <div className={v.format} role="group" aria-label={copy.formatLabel}>
      {STORYBOARD_ORIENTATION_OPTIONS.map(orientation => {
        const Icon = orientation === 'portrait' ? RectangleVertical : RectangleHorizontal;
        return <button type="button" key={orientation} aria-pressed={output.storyboardOrientation === orientation}
          onClick={() => output.onOrientationSelect(orientation)}>
          <Icon size={16} aria-hidden />{orientation === 'portrait' ? '9:16' : '16:9'}
        </button>;
      })}
    </div>}
  </div>;
}
