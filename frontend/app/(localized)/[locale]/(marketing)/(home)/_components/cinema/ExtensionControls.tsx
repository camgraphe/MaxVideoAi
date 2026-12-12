import type { CSSProperties } from 'react';
import { Pause, Play, Volume2, VolumeX } from 'lucide-react';
import { words, type Language } from './locale';

export type Extension = { join: number; added: number };
type Props = Language & {
  extension: Extension; time: number; playing: boolean; muted: boolean;
  label: string; audio: string; toggle: () => void; toggleMute: () => void;
  seek: (time: number, play: boolean) => void;
};

// This timeline describes the authored video frames. Do not fetch the file
// for metadata or move the boundary when the container has trailing audio.
export function ExtensionControls({ locale, extension, time, playing, muted, label, audio, toggle, toggleMute, seek }: Props) {
  const { join, added } = extension;
  const total = join + added;
  const t = words(locale);
  const intro = t('Edited clip', 'Plan modifié', 'Clip editado');
  const end = t('Extension', 'Suite', 'Extensión') + ' +' + added + ' s';
  const instant = Math.min(time, total);
  const clock = '0:' + Math.floor(instant).toString().padStart(2, '0');
  const cut = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(join) + ' s';
  return (
    <div className="mv-controls mv-extension" style={{ '--join': join / total, '--played': instant / total } as CSSProperties}>
      <button type="button" onClick={toggle} aria-label={label}>{playing ? <Pause size={16}/> : <Play fill="currentColor" size={16}/>}</button>
      <span>{clock}</span>
      <div className="mv-timeline">
        <div className="mv-chapters">
          <button type="button" onClick={() => seek(0, true)} aria-current={time < join ? 'step' : undefined}>
            {intro}
          </button>
          <button type="button" onClick={() => seek(join, true)} aria-current={time >= join ? 'step' : undefined}>
            {end}
          </button>
        </div>
        <div className="mv-extend-range">
          <span aria-hidden="true" />
          <input type="range" min={0} step="any" max={total} value={instant}
            aria-label={t('Seek', 'Avancer dans la vidéo', 'Avanzar en el video')}
            aria-valuetext={`${clock} · ${time < join ? intro : end}`}
            onChange={event => seek(event.target.valueAsNumber, false)}/>
        </div>
        <small aria-hidden="true">{cut}</small>
      </div>
      <button type="button" onClick={toggleMute} aria-label={audio}>{muted ? <VolumeX size={19}/> : <Volume2 size={19}/>}</button>
    </div>
  );
}
