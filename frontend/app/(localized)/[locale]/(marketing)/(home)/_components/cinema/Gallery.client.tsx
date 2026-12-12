'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowUpRight, ChevronRight, Images, Play, X } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { words, type Language } from './locale';
import { Path } from './Paths';
import type { Story } from './stories';
import { ScenePlayer } from './ScenePlayer.client';
import { StoryPoster } from './StoryPoster';

function ImagesDialog({ stills, title, caption, close }: { stills: string[]; title: string; caption: string; close: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button className="mv-inline" type="button" aria-haspopup="dialog" onClick={() => ref.current?.showModal()}>
        <Images size={17} />{caption}
      </button>
      <dialog ref={ref} aria-label={title} className="mv-images">
        <div><h3>{title}</h3><button type="button" aria-label={close} onClick={() => ref.current?.close()}><X /></button></div>
        <div>{stills.map((src, index) => <img key={src} src={src} alt={caption + ' ' + (index + 1)} loading="lazy" />)}</div>
      </dialog>
    </>
  );
}

function StoryLink({ story, locale, className, children }: Language & { story: Story; className?: string; children: ReactNode }) {
  return story.promptPage
    ? <Path locale={locale} href={story.promptPage} className={className}>{children}</Path>
    : <a className={className} href={story.watch}>{children}</a>;
}

function Discovery({ story, locale }: Language & { story: Story }) {
  const t = words(locale);
  const narration = useRef<HTMLAudioElement>(null);
  useEffect(() => {
    const audio = narration.current;
    const storyNode = audio?.closest('.mv-story');
    if (!audio || !storyNode) return;
    const pauseOnHide = () => { if (document.hidden) audio.pause(); };
    const observer = new IntersectionObserver(([entry]) => { if (!entry.isIntersecting) audio.pause(); });
    observer.observe(storyNode);
    document.addEventListener('visibilitychange', pauseOnHide);
    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', pauseOnHide);
      audio.pause();
    };
  }, []);

  const guide = {
    image: t('Image-to-video models', 'Modèles image en vidéo', 'Modelos de imagen a video'),
    references: t('Reference-to-video models', 'Modèles avec références', 'Modelos con referencias'),
    audio: t('Audio-to-video with LTX', 'Audio en vidéo avec LTX', 'Audio a video con LTX'),
    text: t('Write a prompt with Milo', 'Écrire avec Milo', 'Escribir con Milo'),
    video: t('Explore MAGI-2', 'Découvrir MAGI-2', 'Explorar MAGI-2'),
  }[story.key];
  const references = story.key === 'image' ? t('First & last frames', 'Images de début et de fin', 'Fotogramas inicial y final')
    : t('See references', 'Voir les références', 'Ver referencias');
  return (
    <div className="mv-story" id={'start-' + story.key} onPlayCapture={event => {
      if (!story.listen) return;
      // Switching from the dialogue to the complete scene must never double the sound.
      event.currentTarget.querySelectorAll<HTMLMediaElement>('audio,video').forEach(player => {
        if (player !== event.target) player.pause();
      });
    }}>
      {story.clip ? (
        <ScenePlayer locale={locale} poster={story.cover} clip={story.clip} alt={story.title}
          startMuted={!story.listen} layout={story.compare ? 'side' : undefined} />
      ) : (
        <a className="mv-story-still" href={story.watch}><StoryPoster src={story.cover} alt="" />
          <Play fill="currentColor" aria-label={story.title} /></a>
      )}
      <div className="mv-story-line">
        <div><small>{story.name} · {story.seconds} s</small>
          <h3><StoryLink locale={locale} story={story}>{story.title} <ArrowUpRight size={20} aria-hidden /></StoryLink></h3>
        </div>
        {story.stills && <ImagesDialog title={story.title} stills={story.stills} caption={references} close={t('Close', 'Fermer', 'Cerrar')} />}
        {story.listen && <audio ref={narration} preload="none" controls src={story.listen} aria-label={t('Listen first', 'Écouter le dialogue', 'Escuchar el diálogo')} />}
      </div>
      <p>{story.body}</p>
      <div className="mv-actions">
        <Link href={`/app?engine=${story.engine}&mode=${story.mode}&lang=${locale}`} prefetch={false} className="mv-action"
          data-analytics-event="cta_click" data-analytics-cta-location="examples_preview_cta" data-analytics-cta-name={story.key}>
          {story.action}<ArrowUpRight size={15} aria-hidden />
        </Link>
        <StoryLink locale={locale} story={story} className="mv-under">{t('View prompt', 'Voir le prompt', 'Ver prompt')}</StoryLink>
        <Path href={story.guide} locale={locale} className="mv-under">{guide}</Path>
      </div>
    </div>
  );
}

export function Gallery({ locale, stories, featured, families }: Language & {
  stories: Story[]; featured: ReactNode; families: ReactNode;
}) {
  const t = words(locale);
  const [view, setView] = useState(0);
  const [index, setIndex] = useState(0);
  const views = [t('By task', 'Par usage', 'Por tarea'), t('Featured', 'Sélection', 'Destacados'), t('By model', 'Par modèle', 'Por modelo')];
  useEffect(() => {
    const visit = () => {
      const match = stories.findIndex(s => '#start-' + s.key === window.location.hash);
      if (match < 0) return;
      setView(0);
      setIndex(match);
      requestAnimationFrame(() => document.getElementById('examples')?.scrollIntoView());
    };
    visit();
    window.addEventListener('hashchange', visit);
    return () => window.removeEventListener('hashchange', visit);
  }, [stories]);

  return (
    <section className="mv-panel mv-gallery" id="examples" aria-labelledby="gallery-title">
      <div className="mv-section-bar" id="creations">
        <div>
          <p className="mv-kicker">{t('AI video examples', 'Exemples de vidéos IA', 'Ejemplos de videos con IA')}</p>
          <h2 className="mv-heading" id="gallery-title">{t('What are you starting with?', 'Vous partez de quoi ?', '¿Con qué quieres empezar?')}</h2>
        </div>
        <div className="mv-actions">
          <div className="mv-switch" id="choose" role="group" aria-labelledby="gallery-title">
            {views.map((label, i) => <button key={i} type="button" aria-pressed={i === view} onClick={() => setView(i)}>{label}</button>)}
          </div>
          <Link className="mv-inline" href="/examples" prefetch={false}>{t('All examples', 'Tous les exemples', 'Ver ejemplos')} <ArrowUpRight size={16} /></Link>
        </div>
      </div>
      <div hidden={view !== 0}>
        <div className="mv-showcase">
          <div className="mv-tasks" role="group" aria-label={views[0]}>
            {stories.map((s, i) => (
              <button type="button" key={s.key} aria-pressed={index === i} onClick={() => setIndex(i)}>
                {s.listen ? <svg viewBox="0 0 94 52" aria-hidden>{[3,9,13,7,23,9,18,26,12,16,5,11,7,12,4,19,33,12,18,10,9,5,14,30,17,14,5,12,8].map((n,k) =>
                  <path key={k} d={`M${5+k*3} ${26-n/2}v${n}`} stroke="currentColor" strokeWidth="2" />)}</svg> :
                  <StoryPoster src={s.thumb ?? s.cover} thumbnail alt="" />}
                <span><strong>{s.detail}</strong><small>{s.intro}</small></span><b>{s.tag}</b><ChevronRight size={18} />
              </button>
            ))}
          </div>
          {view === 0 && <Discovery key={stories[index].key} locale={locale} story={stories[index]} />}
        </div>
      </div>
      <div hidden={view !== 1}>{featured}</div>
      <div hidden={view !== 2}>{families}</div>
    </section>
  );
}
