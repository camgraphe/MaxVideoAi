'use client';

import Image from 'next/image';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import demos from '@/config/home-cinema-demos.json';
import { Pause, Play, RotateCcw } from 'lucide-react';
import { words, type Language } from './locale';

// A scripted walk-through. No API, model execution or credit reservation.
const durations = [1400, 3600, 2500, 3500, 3950, 3750, 3800];
const QUOTE = 5, RENDER = 6, RESULT = 7;

export function StudioDemo({ locale, dialogue, mark, quote }: Language & { dialogue: string[]; mark: string; quote: ReactNode }) {
  const t = words(locale);
  const container = useRef<HTMLDivElement>(null);
  const thread = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [visible, setVisible] = useState(false);
  const [state, setState] = useState<'idle'|'playing'|'paused'|'end'>('idle');
  const [step, setStep] = useState(0);
  const [chars, setChars] = useState(0);
  const running = visible && state === 'playing';
  const next = () => { setStep(s => Math.min(s+1, RESULT)); setChars(0); };

  useEffect(() => {
    const host = container.current;
    if (!host) return;
    let inView = false;
    const visibility = () => {
      const shown = !document.hidden && inView;
      setVisible(shown);
      if (shown && !matchMedia('(prefers-reduced-motion: reduce)').matches &&
        !(navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) {
        setState(current => current === 'idle' ? 'playing' : current);
      }
    };
    const obs = new IntersectionObserver(([entry]) => { inView = entry.intersectionRatio >= .4; visibility(); }, { threshold: [.4] });
    obs.observe(host);
    document.addEventListener('visibilitychange',visibility);
    return () => { obs.disconnect(); document.removeEventListener('visibilitychange',visibility); };
  }, []);

  useEffect(() => {
    if (!running || step === RESULT) { video.current?.pause(); return; }
    const message = dialogue[step];
    let typing: ReturnType<typeof setInterval> | undefined;
    if (message) {
      typing = setInterval(() => {
        setChars(n => Math.min(n + 2, message.length));
      }, Math.min(42, Math.floor(durations[step] * 1.35 / message.length)));
    }
    const timer = setTimeout(next, durations[step]);
    return () => { clearInterval(typing); clearTimeout(timer); };
  }, [running,step,dialogue]);

  useEffect(() => {
    if (!running || step !== RESULT) return;
    const player = video.current;
    if (player) void player.play().catch(e => { if (e.name !== 'AbortError') setState('paused'); });
  }, [step,running]);

  useEffect(() => {
    const el = thread.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
  }, [step,chars]);

  const replay = () => { setStep(0); setChars(0); setState('playing'); };
  const play = t('Play demo','Voir la démo','Ver demo');
  const pause = t('Pause','Pause','Pausar');
  const again = t('Replay demo','Revoir la démo','Repetir demo');
  const generating = t('Generating video…', 'Génération en cours…', 'Generando video…');
  const ask = t('Tell Milo what you have in mind…', 'Décrivez votre idée à Milo…', 'Cuéntale tu idea a Milo…');
  return (
    <div className="mv-demo" ref={container}>
      <div className="mv-demo-bar">
        <Image src={mark} width={22} height={22} alt="" aria-hidden="true" loading="lazy" />
        <strong>{t('Studio demo','Démo Studio','Demo de Studio')}</strong>
        <small>{t('No credits used','Aucun crédit débité','No usa créditos')}</small>
        <button type="button" onClick={() => state === 'end' ? replay() : setState(running ? 'paused' : 'playing')}>
          {state === 'end' ? <RotateCcw size={14} /> : running ? <Pause size={13} /> : <Play size={13} />}
          {state === 'end' ? again : running ? pause : play}
        </button>
      </div>
      <div ref={thread} className="mv-thread" role="region" aria-label={t('Milo conversation','Conversation avec Milo','Conversación con Milo')} tabIndex={0}>
        {dialogue.slice(0,state === 'idle' ? 3 : step+1).map((text,index) =>
          <div className={index%2 ? 'mv-user' : 'mv-milo'} key={index}>
            {index%2 === 0 && <strong>Milo</strong>}
            <p>{index === step && state !== 'idle' ? text.slice(0,chars) : text}</p>
            {index === 3 && (step > 3 || chars >= text.length) && <img width={340} height={191}
              src={demos.studio.reference} alt={t('The woman in the control room','La femme en régie','La mujer de la sala de control')} />}
          </div>)}
        {step >= QUOTE && <div className="mv-bill">
          <div><strong>{t('Price before you generate', 'Prix avant génération', 'Precio antes de generar')}</strong>
            <small>HappyWan Prime · {demos.studio.seconds} s · 720p · {t('Audio on','Avec son','Con audio')}</small></div>
          <div>{quote}</div>
        </div>}
        {step === RENDER && <div className="mv-rendering"><strong>{generating}</strong>
          <span style={{ animationPlayState: running ? 'running' : 'paused' }} /></div>}
        {step === RESULT && <figure className="mv-result">
          <video ref={video} preload="none" src={demos.studio.clip} width={704} height={396} controls muted playsInline
            aria-label="Strictly Live" onEnded={() => setState('end')} onPlay={() => setState('playing')}
            onPause={e => { if (visible && !e.currentTarget.ended) setState('paused'); }} />
          <figcaption>{demos.studio.seconds} s · HappyWan Prime</figcaption>
        </figure>}
      </div>
      <div className="mv-demo-input">
        <span>{step === QUOTE ? t('1 reference image','1 image de référence','1 imagen de referencia') : step === RENDER ? generating : ask}</span>
        <button type="button" disabled={step === RENDER} onClick={() => {
          if (step === RESULT) replay();
          else if (state === 'idle') replay();
          else { setState('playing'); next(); }
        }}>
          {step === RESULT ? again : step === RENDER ? '…' : step === QUOTE ? t('Confirm & generate','Valider et générer','Confirmar y generar') :
            step === QUOTE-1 ? t('Review price','Voir le prix','Ver precio') : state === 'idle' ? play : t('Next','Suite','Siguiente')}
        </button>
      </div>
    </div>
  );
}
