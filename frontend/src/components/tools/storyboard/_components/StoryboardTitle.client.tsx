'use client';
import { useState } from 'react';
import { Check, PencilLine } from 'lucide-react';
import type { StoryboardCopy } from '../_lib/storyboard-workspace-copy';
import s from './storyboard-desk.module.css';

type Props = {
  copy: StoryboardCopy; title: string; sample: boolean; name?: string;
  onName?: (value: string) => void;
};

/** A private scene name never becomes a visual or spoken instruction. */
export function StoryboardTitle({ copy, title, sample, name, onName }: Props) {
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
  const heading = <><span>{label || title}</span>
    {sample ? <small>{copy.sample}</small> : label && title !== copy.storyTitle ? <small>{title}</small> : null}</>;
  return onName ? <button type="button" className={s.title} onClick={() => start(name ?? '')}
    title={copy.nameScene} aria-label={label ? copy.nameScene + ' · ' + label : copy.nameScene}>
    {heading}<PencilLine size={15}/></button>
    : <div className={s.title}>{heading}</div>;
}
