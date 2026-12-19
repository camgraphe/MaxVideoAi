'use client';

import { useEffect, useState } from 'react';
import { Check, Copy, Play, Maximize2, Minimize2 } from 'lucide-react';
import type { AppLocale } from '@/i18n/locales';
import { chapterLink, chapterTime } from '@/lib/academy/time-link';
import { exchangeLabels } from '@/lib/academy/conversation';
import { academyCopy, clock } from '@/lib/academy/copy';

// Only a requested time loads media. The visitor always controls playback.
export function LinkedMoment({ duration }: { duration: number }) {
  useEffect(() => {
    const player = document.querySelector<HTMLVideoElement>('#watch video');
    if (!player) return;
    let start: number | null;
    const seek = () => {
      if (start !== null && start < player.duration) player.currentTime = start;
    };
    const position = () => {
      start = chapterTime(window.location.search, duration);
      if (start === null) return;
      if (player.readyState >= 1) seek();
      else if (start > 0) {
        player.addEventListener('loadedmetadata', seek, { once: true });
        player.preload = 'metadata';
      }
    };
    position();
    window.addEventListener('popstate', position);
    return () => {
      player.removeEventListener('loadedmetadata', seek);
      window.removeEventListener('popstate', position);
    };
  }, [duration]);
  return null;
}

export function Chapter({ time, locale, title }: { time: number; locale: AppLocale; title: string }) {
  const label = clock(time);
  return (
    <a className="academy-chapter" href={chapterLink(time)} aria-label={`${academyCopy[locale].play} ${label} · ${title}`}
      onClick={event => {
        if (event.ctrlKey || event.shiftKey || event.altKey || event.metaKey) return;
        const player = document.querySelector<HTMLVideoElement>('#watch video');
        if (!player) return;
        event.preventDefault();
        player.currentTime = time;
        player.focus({ preventScroll: true });
        const rect = player.getBoundingClientRect();
        if (window.innerWidth <= 780 || rect.height === 0 || rect.top < 78 || rect.bottom > window.innerHeight) {
          player.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
        }
        // Browsers can deny playback. The native controls remain available.
        void player.play().catch(() => undefined);
      }}>
      <Play size={12} fill="currentColor" aria-hidden />{label}
    </a>
  );
}

export function CopyPrompt({ locale, target = 'academy-prompt', message = false }: { locale: AppLocale; target?: string; message?: boolean }) {
  const copy = academyCopy[locale];
  const labels = exchangeLabels[locale];
  const [state, setState] = useState<'idle' | 'copied' | 'error'>('idle');

  useEffect(() => {
    if (state !== 'copied') return;
    const timeout = window.setTimeout(() => setState('idle'), 2500);
    return () => window.clearTimeout(timeout);
  }, [state]);

  async function copyPrompt() {
    const prompt = document.getElementById(target);
    if (!prompt?.textContent) return;
    try {
      await navigator.clipboard.writeText(prompt.textContent);
      setState('copied');
    } catch {
      const selection = window.getSelection();
      selection?.selectAllChildren(prompt);
      setState('error');
    }
  }

  return (
    <>
      <noscript><style>{'.academy-copy { display:none!important }'}</style></noscript>
      <button className="academy-copy" type="button" onClick={copyPrompt}>
        {state === 'copied' ? <Check size={17} aria-hidden /> : <Copy size={17} aria-hidden />}
        <span role="status">{state === 'copied' ? copy.copied : message ? labels.copy : copy.copy}</span>
      </button>
      {state === 'error' ? <p role="status">{message ? labels.error : copy.copyError}</p> : null}
    </>
  );
}


const views = {
  en: ['Enlarge video', 'Return to reading view'],
  fr: ['Agrandir la vidéo', 'Revenir à la lecture'],
  es: ['Ampliar vídeo', 'Volver a la lectura'],
};

export function Cinema({ locale }: { locale: AppLocale }) {
  const [large, setLarge] = useState(false);
  const title = views[locale][large ? 1 : 0];
  const Icon = large ? Minimize2 : Maximize2;

  useEffect(() => {
    if (!large) return;
    function leave(event: KeyboardEvent) {
      if (event.key === 'Escape' && !document.fullscreenElement && !document.querySelector('dialog[open]')) setLarge(false);
    }
    window.addEventListener('keydown', leave);
    return () => window.removeEventListener('keydown', leave);
  }, [large]);

  return (
    <button className="academy-theater" type="button" aria-controls="watch" aria-pressed={large}
      aria-label={title} title={title} onClick={() => {
        setLarge(value => !value);
        requestAnimationFrame(() => {
          document.getElementById('watch')?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
        });
      }}>
      <Icon aria-hidden size={16} />
    </button>
  );
}
