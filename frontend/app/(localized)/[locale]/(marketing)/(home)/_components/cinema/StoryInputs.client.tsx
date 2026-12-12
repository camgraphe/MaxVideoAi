'use client';

import Image from 'next/image';
import { useRef, useState } from 'react';
import { ArrowRight, ArrowUpRight, Plus, TextCursorInput, X } from 'lucide-react';
import { isOptimizablePublicMediaUrl } from '@/lib/media-helpers';
import { words, type Language } from './locale';
import type { Story } from './stories';

type Source = { src: string; label: string; description: string };

function inputs(story: Story, locale: Language['locale']): Source[] {
  const t = words(locale);
  const labels = story.key === 'image' ? [
    [t('First frame', 'Début', 'Inicio'), t('The yellow greenhouse door is closed.', 'La porte jaune de la serre est fermée.', 'La puerta amarilla del invernadero está cerrada.')],
    [t('Last frame', 'Fin', 'Final'), t('The open door reveals the garden.', 'La porte ouverte dévoile le jardin.', 'La puerta abierta deja ver el jardín.')],
  ] : story.key === 'references' ? [
    [t('Product', 'Produit', 'Producto'), t('A watch with an orange strap.', 'Une montre au bracelet orange.', 'Un reloj con correa naranja.')],
    [t('Portrait', 'Portrait', 'Retrato'), t('The driver in a burgundy coat.', 'La conductrice en manteau bordeaux.', 'La conductora con un abrigo color vino.')],
  ] : [[t('Character reference', 'Personnage de référence', 'Personaje de referencia'),
    t('Vesper in a pink jacket.', 'Vesper en veste rose.', 'Vesper con un saco rosa.')]];
  return (story.stills ?? []).slice(0, labels.length).map((src, i) => ({ src, label: labels[i][0], description: labels[i][1] }));
}

function Still({ item, large = false }: { item: Source; large?: boolean }) {
  return (
    <Image src={item.src} alt={large ? item.description : ''} width={large ? 960 : 56} height={large ? 540 : 36}
      sizes={large ? '(max-width: 1024px) 94vw, 960px' : '(max-width: 650px) 38px, 56px'}
      loading={large ? 'eager' : 'lazy'} fetchPriority={large ? 'auto' : 'low'}
      unoptimized={!isOptimizablePublicMediaUrl(item.src)} />
  );
}

export function StoryInputs({ story, locale }: Language & { story: Story }) {
  const t = words(locale);
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLButtonElement | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const frames = story.key === 'image';
  const LabelIcon = frames ? ArrowRight : Plus;
  if (story.promptExcerpt && story.watch) {
    return (
      <a className="mv-inputs mv-prompt" href={story.watch + '#example-reader-prompt-title'}
        aria-label={t('Read the full prompt', 'Lire le prompt complet', 'Leer el prompt completo') + ' · ' + story.title}>
        <TextCursorInput size={19} aria-hidden />
        <span>
          <b>Prompt</b>
          <span lang="en">{story.promptExcerpt.lead}<span className="mv-prompt-rest"> {story.promptExcerpt.rest}</span></span>
        </span>
        <ArrowUpRight size={17} aria-hidden />
      </a>
    );
  }
  if (!story.stills?.length) return null;
  const items = inputs(story, locale);
  const current = selected === null ? null : items[selected];
  const title = frames ? t('First & last frames', 'Images de début et de fin', 'Fotogramas inicial y final')
    : t('Reference images', 'Images de référence', 'Imágenes de referencia');
  return (
    <>
      <div className={items.length === 1 ? 'mv-character' : 'mv-inputs'} role="group" aria-label={title}>
        {items.map((item, index) => (
          <button key={item.src} type="button" aria-haspopup="dialog" onClick={event => {
            event.currentTarget.closest('.mv-story')?.querySelector('video')?.pause();
            opener.current = event.currentTarget;
            setSelected(index);
            dialog.current?.showModal();
          }}>
            {index > 0 && <LabelIcon size={15} strokeWidth={1.8} aria-hidden />}
            <Still item={item} />{item.label}
          </button>
        ))}
      </div>
      <dialog className="mv-input-viewer" ref={dialog} aria-label={title + ' · ' + story.title}
        onClose={() => {
          setSelected(null);
          opener.current?.focus({ preventScroll: true });
        }} onClick={event => {
          if (event.target === event.currentTarget) dialog.current?.close();
        }} onKeyDown={event => {
          if (items.length < 2 || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
          event.preventDefault();
          setSelected(index => ((index ?? 0) + (event.key === 'ArrowLeft' ? -1 : 1) + items.length) % items.length);
        }}>
        <div>
          <div className="mv-input-heading">
            <span>{story.title}</span>
            <button type="button" aria-label={t('Close', 'Fermer', 'Cerrar')} onClick={() => dialog.current?.close()}><X size={21} /></button>
          </div>
          {current && <>
            <figure aria-live="polite">
              <Still key={current.src} item={current} large />
              <figcaption>{current.label}</figcaption>
            </figure>
            {items.length > 1 && <div className="mv-input-switch" role="group" aria-label={title}>
              {items.map((item, index) => (
                <button key={item.src} type="button" aria-pressed={selected === index} onClick={() => setSelected(index)}>
                  <Still item={item} />{item.label}
                </button>
              ))}
            </div>}
          </>}
        </div>
      </dialog>
    </>
  );
}
