'use client';

import { useEffect, useState } from 'react';
import { Check, Copy, Play } from 'lucide-react';
import type { AppLocale } from '@/i18n/locales';
import { academyCopy, clock } from '@/lib/academy/copy';

export function Chapter({ time, locale, title }: { time: number; locale: AppLocale; title: string }) {
  const label = clock(time);
  return (
    <a className="academy-chapter" href="#watch" aria-label={`${academyCopy[locale].play} ${label} · ${title}`}
      onClick={event => {
        if (event.ctrlKey || event.shiftKey || event.altKey || event.metaKey) return;
        const player = document.querySelector<HTMLVideoElement>('#watch video');
        if (!player) return;
        event.preventDefault();
        player.currentTime = time;
        player.focus({ preventScroll: true });
        player.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
        // Browsers can deny playback. The native controls remain available.
        void player.play().catch(() => undefined);
      }}>
      <Play size={12} fill="currentColor" aria-hidden />{label}
    </a>
  );
}

export function CopyPrompt({ locale }: { locale: AppLocale }) {
  const copy = academyCopy[locale];
  const [state, setState] = useState<'idle' | 'copied' | 'error'>('idle');

  useEffect(() => {
    if (state !== 'copied') return;
    const timeout = window.setTimeout(() => setState('idle'), 2500);
    return () => window.clearTimeout(timeout);
  }, [state]);

  async function copyPrompt() {
    const prompt = document.getElementById('academy-prompt');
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
        <span role="status">{state === 'copied' ? copy.copied : copy.copy}</span>
      </button>
      {state === 'error' ? <p role="status">{copy.copyError}</p> : null}
    </>
  );
}
