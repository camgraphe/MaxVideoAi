'use client';

import { useState } from 'react';
import { Check, Flag } from 'lucide-react';
import { qualityReasons, type QualityMark, type QualityReason, type QualitySample, type QualitySession } from '@/lib/admin/quality-review';
import type { ModerationSurface, ModerationVideo } from './moderation-types';

type Props = {
  item: ModerationVideo;
  surface: ModerationSurface;
  marks: QualitySession;
  onMark: (id: string, value: QualitySample | null) => void;
};

export function ReviewQuality({ item, surface, marks, onMark }: Props) {
  const mark = marks.get(item.id);
  const options = Object.entries(qualityReasons).filter(([reason]) => {
    if (surface === 'image') return !['motion','audio','sync','noise','voice','cut'].includes(reason);
    if (surface === 'audio') return !['motion','text','subject','face'].includes(reason);
    return true;
  });
  const choose = (choice: QualityMark) => onMark(item.id, mark?.mark === choice ? null : {
    surface, model: item.engineLabel || item.engineId || 'Inconnu', mark: choice, reason: 'general',
  });
  return <div className="review-rating" role="group" aria-label="Mon avis sur la création">
    <span>Mon avis</span>
    <button type="button" aria-pressed={mark?.mark === 'good'} onClick={() => choose('good')}><Check size={14}/>Réussi</button>
    <button type="button" aria-pressed={mark?.mark === 'issue'} onClick={() => choose('issue')}><Flag size={13}/>À revoir</button>
    {mark?.mark === 'issue' ? <select aria-label="Point à améliorer" value={mark.reason}
      onChange={event => onMark(item.id, { ...mark, reason: event.target.value as QualityReason })}>
      {options.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
    </select> : null}
  </div>;
}

export function useReviewQuality() {
  const [savedKey,setSavedKey]=useState<string|null>(null);
  const [marks,setMarks] = useState<QualitySession>(new Map());
  const onMark = (id: string, value: QualitySample | null) => {
    setMarks(current => {
      const updated = new Map(current);
      if (value) updated.set(id, value);
      else updated.delete(id);
      return updated;
    });
  };
  return { marks, onMark, savedKey, setSavedKey, clear: () => { setMarks(new Map()); setSavedKey(null); } };
}
