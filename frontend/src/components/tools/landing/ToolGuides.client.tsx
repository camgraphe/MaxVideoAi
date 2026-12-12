'use client';

import React, { useRef, useState } from 'react';
import { ArrowUpRight, BookOpen, Check, ChevronDown, X } from 'lucide-react';
import Image from 'next/image';

type Props = {
  label: string;
  close: string;
  all: string;
  allHref: string;
  inPage: boolean;
  entries: Array<{ title: string; href: string; current: boolean; source?: string }>;
};

export function ToolGuides({ label, close, all, allHref, inPage, entries }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const [loadArt, setLoadArt] = useState(false);

  function show(event: React.MouseEvent<HTMLButtonElement>) {
    // Safari doesn't focus a button on pointer click. Give the native dialog
    // a stable return target when it closes, including on Escape.
    event.currentTarget.focus({ preventScroll: true });
    // All guide links are present in the initial HTML. Fetch artwork only on first open.
    setLoadArt(true);
    ref.current?.showModal();
    ref.current?.scrollTo(0, 0);
  }

  return (
    <>
      <button
        type="button"
        className={inPage ? 'tool-guide-picker' : 'mv-guide-launch'}
        aria-haspopup="dialog"
        aria-controls="tool-guides"
        onClick={show}
      >
        <span><BookOpen size={18} strokeWidth={1.5} aria-hidden /></span>
        {label}
        {inPage && <ChevronDown size={15} aria-hidden />}
      </button>
      <dialog
        id="tool-guides"
        className="mv-guide-index"
        ref={ref}
        aria-labelledby="guides-title"
        onClick={event => {
          if (event.target === event.currentTarget) event.currentTarget.close();
        }}
      >
        <div>
          <div className="mv-guide-top">
            <h3 id="guides-title"><BookOpen size={24} strokeWidth={1.6} aria-hidden />{label}</h3>
            <button type="button" aria-label={close} onClick={() => ref.current?.close()}>
              <X size={20} aria-hidden />
            </button>
          </div>
          <nav aria-label={label}>
            {entries.map(({ title, href, source, current }) => (
              <a
                key={href}
                href={href}
                aria-current={current ? 'page' : undefined}
                onClick={event => {
                  if (!current || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                  event.preventDefault();
                  ref.current?.close();
                }}
              >
                {loadArt && source ? (
                  <Image src={source} alt="" width={90} height={56} sizes="(max-width: 660px) 62px, 84px" loading="eager" />
                ) : <span aria-hidden className="mv-guide-placeholder" />}
                <span>{title}</span>
                {current ? <Check size={18} aria-hidden /> : <ArrowUpRight size={17} aria-hidden />}
              </a>
            ))}
          </nav>
          <a className="mv-guide-more" href={allHref} onClick={() => ref.current?.close()}>
            {all} <ArrowUpRight size={15} aria-hidden />
          </a>
        </div>
      </dialog>
    </>
  );
}
