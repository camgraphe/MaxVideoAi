'use client';

import Image from 'next/image';
import { Check, ChevronLeft, ChevronRight, Copy, Expand, SlidersHorizontal, X } from 'lucide-react';
import { Children, useEffect, useRef, useState, type ReactNode, type TouchEvent } from 'react';
import { PublicVideoPlayer } from '@/components/media/PublicVideoPlayer.client';
import type { AppLocale } from '@/i18n/locales';
import s from './guide.module.css';

const labels = {
  en: {
    prev: 'Previous',
    next: 'Next',
    close: 'Close',
    zoom: 'Enlarge',
    copy: 'Copy prompt',
    done: 'Copied',
    select: 'Text selected',
    still: 'View frame',
    silent: 'Silent excerpt',
    vo: 'Original audio',
    frames: 'Choose a frame',
  },
  fr: {
    prev: 'Précédent',
    next: 'Suivant',
    close: 'Fermer',
    zoom: 'Agrandir',
    copy: 'Copier le prompt',
    done: 'Copié',
    select: 'Texte sélectionné',
    still: 'Voir l’image',
    silent: 'Extrait muet',
    vo: 'VO · sous-titres FR',
    frames: 'Choisir une image',
  },
  es: {
    prev: 'Anterior',
    next: 'Siguiente',
    close: 'Cerrar',
    zoom: 'Ampliar',
    copy: 'Copiar prompt',
    done: 'Copiado',
    select: 'Texto seleccionado',
    still: 'Ver fotograma',
    silent: 'Fragmento sin audio',
    vo: 'Audio en inglés · subtítulos en español',
    frames: 'Elegir fotograma',
  },
};
const base = '/assets/blog/sol/';
type Local = { locale: AppLocale };
type Picture = { src: string; caption: string; alt?: string };

// Native scrolling, keyboard controls and pinch zoom remain available.
function useSwipe(change: (by: number) => void) {
  const start = useRef<{ x: number; y: number } | null>(null);
  return {
    onTouchStart(e: TouchEvent) {
      const t = e.touches[0];
      start.current = e.touches.length === 1 ? { x: t.clientX, y: t.clientY } : null;
    },
    onTouchCancel() {
      start.current = null;
    },
    onTouchEnd(e: TouchEvent) {
      if (!start.current) return;
      const dx = e.changedTouches[0].clientX - start.current.x;
      const dy = e.changedTouches[0].clientY - start.current.y;
      start.current = null;
      if (Math.abs(dx) > Math.max(50, Math.abs(dy) * 1.65)) change(dx > 0 ? -1 : 1);
    },
  };
}

// Let readers compare the reference voice and the two performances without overlapping audio.
export function Listen({ children }: { children: ReactNode }) {
  return (
    <div
      className={s.grid}
      onPlayCapture={(event) => {
        event.currentTarget.querySelectorAll<HTMLMediaElement>('audio, video').forEach((player) => {
          if (player !== event.target && !player.paused) player.pause();
        });
      }}
    >
      {children}
    </div>
  );
}

export function Prompt({ locale, title, text }: Local & { title: string; text: string }) {
  const [status, setStatus] = useState('');
  const ref = useRef<HTMLParagraphElement>(null);
  const c = labels[locale];
  useEffect(() => {
    if (!status) return;
    const id = setTimeout(() => setStatus(''), 2400);
    return () => clearTimeout(id);
  }, [status]);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setStatus(c.done);
    } catch {
      const selection = window.getSelection();
      if (!selection || !ref.current) return;
      selection.selectAllChildren(ref.current);
      setStatus(c.select);
    }
  }
  return (
    <aside className={s.prompt}>
      <div>
        <strong>
          <SlidersHorizontal size={16} aria-hidden />
          {title}
        </strong>
        <button onClick={copy} type="button" aria-live="polite">
          {status === c.done ? <Check size={16} aria-hidden /> : <Copy size={15} aria-hidden />}
          {status || c.copy}
        </button>
      </div>
      <p ref={ref}>{text}</p>
    </aside>
  );
}

function Lightbox({
  locale,
  pictures,
  index,
  select,
}: Local & {
  pictures: Picture[];
  index: number;
  select: (next: number | null) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const c = labels[locale];
  const step = (by: number) => select((index + by + pictures.length) % pictures.length);
  const swipe = useSwipe(step);
  const { src, caption, alt } = pictures[index];
  useEffect(() => {
    const node = ref.current!;
    node.showModal();
    return () => node.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className={s.box}
      aria-label={caption}
      onClose={(e) => {
        if (!e.currentTarget.open) select(null);
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) ref.current?.close();
      }}
      onKeyDown={(e) => {
        if (e.key === 'ArrowLeft') step(-1);
        if (e.key === 'ArrowRight') step(1);
      }}
    >
      <button className={s.close} type="button" aria-label={c.close} onClick={() => ref.current?.close()}>
        <X />
      </button>
      <div className={s.big} {...swipe}>
        <Image fill unoptimized={src.startsWith('/academy-media/')} src={src} sizes="94vw" alt={alt ?? caption} />
      </div>
      <div className={s.row}>
        {pictures.length > 1 && (
          <button type="button" aria-label={c.prev} onClick={() => step(-1)}>
            <ChevronLeft />
          </button>
        )}
        <span aria-live="polite">
          {pictures.length > 1 && index + 1 + ' / ' + pictures.length + ' · '}
          {caption}
        </span>
        {pictures.length > 1 && (
          <button type="button" aria-label={c.next} onClick={() => step(1)}>
            <ChevronRight />
          </button>
        )}
      </div>
    </dialog>
  );
}

export function Pictures({
  locale,
  pictures,
  kind,
}: Local & {
  pictures: Picture[];
  kind: 'hero' | 'wardrobe' | 'single' | 'story' | 'inputs' | 'screens';
}) {
  const [index, setIndex] = useState<number | null>(null);
  const [screen, setScreen] = useState(0);
  const tabs = kind === 'screens';
  const swipe = useSwipe((by) => setScreen((i) => (i + by + pictures.length) % pictures.length));
  return (
    <div className={s[kind]}>
      <div className={s.pictures} {...(tabs ? swipe : {})}>
        {pictures.map(({ src, caption, alt }, i) => (
          <figure key={src} hidden={tabs && screen !== i}>
            <button type="button" onClick={() => setIndex(i)} aria-label={labels[locale].zoom + ' · ' + caption}>
              <Image
                fill
                unoptimized={tabs}
                src={src}
                alt={alt || caption}
                sizes={
                  kind === 'hero'
                    ? i
                      ? '(min-width: 1320px) 420px, (min-width: 851px) 36vw, 56vw'
                      : '(min-width: 1320px) 850px, (min-width: 851px) 67vw, (min-width: 561px) 95vw, 125vw'
                    : kind === 'screens' || kind === 'single'
                      ? '(min-width: 900px) 670px, 94vw'
                      : kind === 'story'
                        ? '(max-width: 560px) 76vw, 33vw'
                        : '(min-width: 900px) 360px, 48vw'
                }
                priority={kind === 'hero' && i === 0}
              />
              <Expand size={17} aria-hidden />
            </button>
            {!tabs && <figcaption>{caption}</figcaption>}
          </figure>
        ))}
      </div>
      {tabs && (
        <div className={s.tabs}>
          {pictures.map((p, i) => (
            <button type="button" key={p.src} aria-pressed={i === screen} onClick={() => setScreen(i)}>
              {p.caption}
            </button>
          ))}
        </div>
      )}
      {index !== null && <Lightbox locale={locale} pictures={pictures} index={index} select={setIndex} />}
    </div>
  );
}

export function Deck({ locale, names, children }: Local & { names: string[]; children: ReactNode }) {
  const [index, setIndex] = useState(0);
  const step = (by: number) => setIndex((i) => (i + by + names.length) % names.length);
  const swipe = useSwipe(step);
  const c = labels[locale];
  return (
    <div className={s.deck}>
      <div className={s.tabs}>
        <button type="button" aria-label={c.prev} onClick={() => step(-1)}>
          <ChevronLeft size={18} />
        </button>
        {names.map((name, i) => (
          <button key={name} type="button" onClick={() => setIndex(i)} aria-pressed={index === i}>
            {name}
          </button>
        ))}
        <button type="button" aria-label={c.next} onClick={() => step(1)}>
          <ChevronRight size={18} />
        </button>
      </div>
      <div {...swipe}>{Children.toArray(children)[index]}</div>
    </div>
  );
}

export function Film({ locale, name, title }: Local & { name: string; title: string }) {
  const voiced = ['bank', 'walk', 'snow'].includes(name);
  return (
    <figure className={s.film}>
      <div>
        <PublicVideoPlayer
          key={name}
          title={title}
          locale={locale}
          src={base + name + '.mp4'}
          poster={base + name + '.webp'}
          deferPoster
          surface="academy"
        >
          {voiced && locale !== 'en' && (
            <track
              kind="subtitles"
              srcLang={locale}
              label={locale === 'fr' ? 'Français' : 'Español latinoamericano'}
              src={base + name + '.' + locale + '.vtt'}
              default
            />
          )}
          {voiced && <track kind="captions" srcLang="en" label="English" src={base + name + '.en.vtt'} />}
        </PublicVideoPlayer>
      </div>
      <figcaption>
        <b>{title}</b>
        <span>{voiced ? labels[locale].vo : labels[locale].silent}</span>
      </figcaption>
    </figure>
  );
}

const times = ['5.25', '14.15', '19.04', '25.75'];

const frameAlts = {
  en: [
    'Sol inside the plane',
    'Snow obscuring Sol’s face',
    'Sol sliding downhill on the bag',
    'Sol on the beach with snow on his cap',
  ],
  fr: [
    'Sol dans l’avion',
    'Visage de Sol masqué par la neige',
    'Sol dévale la pente sur le sac',
    'Sol sur la plage, de la neige sur sa casquette',
  ],
  es: [
    'Sol en el avión',
    'La nieve cubre la cara de Sol',
    'Sol baja por la pendiente sobre la bolsa',
    'Sol en la playa con nieve en la gorra',
  ],
};

export function Frames({ locale, tips }: Local & { tips: string[] }) {
  const [index, setIndex] = useState(3);
  const [zoom, setZoom] = useState<number | null>(null);
  const scope = useRef<HTMLDivElement>(null);
  const desired = useRef<number | null>(null);
  const c = labels[locale];
  function seek() {
    const node = scope.current?.querySelector('video');
    if (node && desired.current !== null && node.readyState >= 1) {
      node.currentTime = desired.current;
      desired.current = null;
    }
  }
  function choose(i: number) {
    setIndex(i);
    const node = scope.current?.querySelector('video');
    if (!node) return;
    node.pause();
    desired.current = Number(times[i]);
    if (node.readyState >= 1) seek();
    else if (node.preload !== 'auto' || node.error) {
      node.preload = 'auto';
      node.load();
    }
  }
  const pictures = times.map((t, i) => ({
    src: base + 'take-' + t + '.webp',
    alt: frameAlts[locale][i],
    caption: tips[i],
  }));
  return (
    <div ref={scope} className={s.frames} onLoadedMetadataCapture={seek}>
      <Film locale={locale} name="snow" title="Stay With the Bag · 30 s" />
      <div className={s.strip} role="group" aria-label={c.frames}>
        {pictures.map((p, i) => (
          <button type="button" key={p.src} aria-pressed={index === i} onClick={() => choose(i)}>
            <Image src={p.src} width={280} height={158} alt={p.alt} sizes="(min-width: 900px) 160px, 23vw" />
            <span>{'00:' + times[i].padStart(5, '0')}</span>
          </button>
        ))}
      </div>
      <div className={s.decision}>
        <span aria-live="polite">{tips[index]}</span>
        <button type="button" onClick={() => setZoom(index)}>
          <Expand size={16} aria-hidden />
          {c.still}
        </button>
      </div>
      {zoom !== null && <Lightbox locale={locale} pictures={pictures} index={zoom} select={setZoom} />}
    </div>
  );
}
