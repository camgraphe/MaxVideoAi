'use client';
import { useState } from 'react';
import { Check, ChevronDown, PencilLine } from 'lucide-react';
import type { StoryboardCopy } from '../_lib/storyboard-workspace-copy';
import s from './storyboard-desk.module.css';

type Props = {
  copy: StoryboardCopy; title: string; sample: boolean; name?: string; open: () => void;
  onName?: (value: string) => void;
};

/** A private scene name never becomes a visual or spoken instruction. */
export function StoryboardTitle({ copy, title, sample, name, open, onName }: Props) {
  const [before, start] = useState<string>();
  const label = name?.trim();
  if (before !== undefined && onName) return <div className={s.rename}>
    <input type="text" autoFocus maxLength={80} aria-label={copy.nameScene} placeholder={title}
      value={name ?? ''} onChange={event => onName(event.currentTarget.value)}
      onBlur={() => start(undefined)}
      onKeyDown={event => {
        if (event.nativeEvent.isComposing) return;
        if (event.key === 'Enter' || event.key === 'Escape') {
          event.preventDefault();
          if (event.key === 'Escape') onName(before);
          start(undefined);
        }
      }} />
    <Check aria-hidden size={16}/>
  </div>;
  return <div className={s.named}>
    <button type="button" className={s.title} onClick={open} aria-haspopup="dialog">
      <span>{label || title}</span>
      {sample ? <small>{copy.sample}</small> : label && title !== copy.storyTitle ? <small>{title}</small> : null}
      <ChevronDown size={16}/>
    </button>
    {onName && <button type="button" className={s.nameButton} onClick={() => start(name ?? '')}
      title={copy.nameScene} aria-label={copy.nameScene}><PencilLine size={15}/></button>}
  </div>;
}
