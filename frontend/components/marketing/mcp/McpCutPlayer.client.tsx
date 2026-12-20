'use client';

import { useId, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { ArrowUpRight, Play, X } from 'lucide-react';
import { CopyPromptButton } from '@/components/CopyPromptButton';
import { PublicVideoPlayer } from '@/components/media/PublicVideoPlayer.client';
import type { AppLocale } from '@/i18n/locales';
import type { StoryCopy } from './creation-stories-copy';

import films from './showcase/film-sources.json';

const edits = [10, 8] as const;
const path = '/media/mcp/creations/follow-the-red-';

export function McpCutPlayer({
  locale,
  copy,
  guide,
  inGuide,
  showcase = false,
}: {
  locale: AppLocale;
  copy: StoryCopy;
  guide: string;
  inGuide: boolean;
  showcase?: boolean;
}) {
  const [cut, setCut] = useState(0);
  const movie = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const labelId = useId();
  const sec = edits[cut];
  const title = `Follow the Red · ${sec} s`;

  function playCut(next: number) {
    const current = movie.current?.querySelector('video');
    const muted = current?.muted;
    const volume = current?.volume;
    current?.pause();
    // Keep playback inside the user gesture on mobile. Remount the shared
    // reader only for a different file so it owns its own retry state.
    if (cut !== next) flushSync(() => setCut(next));
    const selected = movie.current?.querySelector('video');
    if (!selected) return;
    if (muted !== undefined) selected.muted = muted;
    if (volume !== undefined) selected.volume = volume;
    if (selected.readyState) selected.currentTime = 0;
    void selected.play().catch(() => {
      /* Native controls and retry remain available. */
    });
  }

  return (
    <>
      <div className={showcase ? 'recut-movie' : 'mcp-edit-movie'} ref={movie} data-creation-film="follow-the-red">
        <PublicVideoPlayer
          key={sec}
          src={films[`red-${sec}`]}
          poster={`${path}${sec}.webp`}
          title={title}
          locale={locale}
          deferPoster
          className="h-full w-full object-contain"
        />
      </div>
      <div className={showcase ? 'recut-actions' : 'mcp-edit-actions'}>
        <div className={showcase ? 'recut-choices' : 'mcp-edit-choices'} role="group" aria-label={copy.variants}>
          {edits.map((length, i) => (
            <button
              type="button"
              key={length}
              data-edition={showcase ? i : undefined}
              aria-pressed={cut === i}
              aria-label={`${copy.play} · ${length} s · ${copy.choices[i]}`}
              onClick={() => playCut(i)}
            >
              {showcase ? (
                <>
                  <i>
                    <Play aria-hidden="true" fill="currentColor" size={20} />
                  </i>
                  <span>{copy.choices[i]}</span>
                </>
              ) : (
                <>
                  <span>
                    <Play aria-hidden="true" fill="currentColor" size={15} />
                  </span>
                  {copy.choices[i]}
                </>
              )}
              <time dateTime={`PT${length}S`}>{length === 10 ? '0:10' : '0:08'}</time>
            </button>
          ))}
        </div>
        {showcase ? (
          <div className="recut-links">
            <button type="button" className="prompt-copy" data-recipe={sec} aria-haspopup="dialog">
              {copy.make} <ArrowUpRight size={20} aria-hidden="true" />
            </button>
            <a className="textlink" href={guide}>
              {copy.connect} <ArrowUpRight size={20} aria-hidden="true" />
            </a>
          </div>
        ) : (
          <>
            <div className="mcp-edit-links">
              <button
                type="button"
                className="mcp-button"
                aria-haspopup="dialog"
                onClick={() => {
                  movie.current?.querySelector('video')?.pause();
                  dialog.current?.showModal();
                }}
              >
                {copy.make} <ArrowUpRight size={16} aria-hidden="true" />
              </button>
              <a className="mcp-text-link" href={guide}>
                {inGuide ? copy.go : copy.connect} <ArrowUpRight size={16} aria-hidden="true" />
              </a>
            </div>
            <dialog ref={dialog} className="mcp-edit-dialog" aria-labelledby={labelId}>
              <div>
                <h3 id={labelId}>{title}</h3>
                <button type="button" onClick={() => dialog.current?.close()} aria-label={copy.close}>
                  <X size={20} aria-hidden="true" />
                </button>
              </div>
              <p>{copy.sourceNote}</p>
              <blockquote>
                <strong>{copy.promptLabel}</strong>
                {copy.prompt[cut]}
              </blockquote>
              <CopyPromptButton
                key={cut}
                prompt={copy.prompt[cut]}
                copyLabel={copy.copy}
                copiedLabel={copy.copied}
              />
            </dialog>
          </>
        )}
        <noscript>
          <style>
            {'.mcp-edit-choices,.mcp-edit-links button,.recut-choices,.recut-links button{display:none!important}'}
          </style>
          <details>
            <summary>{copy.make}</summary>
            <p>{copy.prompt[0]}</p>
          </details>
        </noscript>
      </div>
    </>
  );
}
