'use client';

import Link from 'next/link';
import { CalendarClock, ChevronLeft, CircleCheck, Youtube } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { creatorFilmFor } from '../_lib/creator-films';
import { useCreatorControlsReady } from '../_lib/use-creator-controls-ready';
import { previewYouTubeDraft } from '../_lib/youtube-preview';
import s from './publishing-preview.module.css';

const sample = creatorFilmFor('officiel-pr-067')!;
type SavedVideo = Extract<ReturnType<typeof previewYouTubeDraft>, { ok: true }>;

export function CreatorPublishingPreview() {
  const ready = useCreatorControlsReady();
  const [title, setTitle] = useState('Camping au bord du vide');
  const [description, setDescription] = useState('Un court métrage créé avec MaxVideoAI.\n\n#MaxVideoAI #Shorts');
  const [mode, setMode] = useState<'now' | 'schedule'>('schedule');
  const [date, setDate] = useState('');
  const [commercial, setCommercial] = useState(true);
  const [synthetic, setSynthetic] = useState(true);
  const [saved, setSaved] = useState<SavedVideo | null>(null);
  const [error, setError] = useState('');

  function simulate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = previewYouTubeDraft({ title, description, publishAt: mode === 'schedule' ? date : null, commercial, synthetic });
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setError('');
    setSaved(result);
  }

  const scheduledAt = saved?.video.status.privacyStatus === 'private' ? saved.video.status.publishAt : null;

  return (
    <div className={s.preview}>
      <Link href="/fr/createurs#preparer" className={s.back}><ChevronLeft size={17} aria-hidden="true" /> Créateurs</Link>
      <header className={s.header}>
        <h1>Préparer un Short YouTube</h1>
        <p>Essai local sur une chaîne de démonstration.</p>
      </header>
      <div className={s.layout}>
        <div className={s.screen}>
          <video src={sample.src} poster={sample.poster} controls playsInline preload="none" aria-label="Camping au bord du vide" />
          <div className={s.source}><Youtube size={20} aria-hidden="true" /><span>Chaîne de démonstration<small>Camping au bord du vide</small></span></div>
        </div>
        {saved ? (
          <section aria-labelledby="publication-preview-result" className={s.receipt}>
            <CircleCheck size={24} aria-hidden="true" />
            <h2 id="publication-preview-result">
              {scheduledAt ? 'Programmation simulée' : 'Mise en ligne simulée'}
            </h2>
            <p>{saved.video.snippet.title}</p>
            {scheduledAt && (
              <p>Heure de mise en ligne choisie <time dateTime={scheduledAt}>
                {new Date(scheduledAt).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' })}
              </time></p>
            )}
            <p>La vidéo reste dans cet aperçu. La confirmation réelle de YouTube permettrait ensuite de suivre la publication.</p>
            <button type="button" className={s.secondary} onClick={() => setSaved(null)}>Modifier le brouillon</button>
          </section>
        ) : (
          <form onSubmit={simulate} aria-busy={!ready}>
            <fieldset className={s.fields} disabled={!ready}>
              <label>
                Titre
                <input name="title" value={title} maxLength={100} onChange={(event) => setTitle(event.target.value)} required />
              </label>
              <label>
                Description et hashtags
                <textarea name="description" rows={5} value={description} onChange={(event) => setDescription(event.target.value)} />
              </label>
              <div className={s.disclosures}>
                <label><input type="checkbox" checked={commercial} onChange={(event) => setCommercial(event.target.checked)} /> Collaboration commerciale déclarée</label>
                <label><input type="checkbox" checked={synthetic} onChange={(event) => setSynthetic(event.target.checked)} /> Contenu synthétique déclaré</label>
              </div>
              <fieldset>
                <legend>Mise en ligne</legend>
                <div className={s.choices}>
                  <label><input type="radio" name="mode" checked={mode === 'now'} onChange={() => { setError(''); setMode('now'); }} /> Maintenant</label>
                  <label><input type="radio" name="mode" checked={mode === 'schedule'} onChange={() => { setError(''); setMode('schedule'); }} /> Programmer</label>
                </div>
                {mode === 'schedule' && (
                  <label className={s.when}>
                    <span><CalendarClock size={16} aria-hidden="true" /> Date et heure locales</span>
                    <input type="datetime-local" value={date} onChange={(event) => setDate(event.target.value)} required />
                  </label>
                )}
              </fieldset>
              {error && <p role="alert" className={s.error}>{error}</p>}
              <button className={s.confirm} type="submit">{mode === 'schedule' ? 'Simuler la programmation' : 'Simuler la mise en ligne'}</button>
            </fieldset>
          </form>
        )}
      </div>
    </div>
  );
}
