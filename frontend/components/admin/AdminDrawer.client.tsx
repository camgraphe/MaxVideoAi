'use client';

import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import type { ReactNode } from 'react';
import { useEffect, useId, useRef } from 'react';
import { useAccessibleModal } from '@/components/ui/useAccessibleModal';

type Props = {
  title: string; subtitle?: string; children: ReactNode;
  onClose: () => void; previous?: () => void; next?: () => void;
  wide?: boolean; busy?: boolean; steppingDisabled?: boolean; extra?: ReactNode; label?: string;
};

export function AdminDrawer({ title, subtitle, children, onClose, previous, next, busy, wide, steppingDisabled, extra, label }: Props) {
  const heading = useId();
  const content = useRef<HTMLDivElement>(null);
  const { dialogRef, onDialogKeyDown } = useAccessibleModal<HTMLElement>({ onClose, closeDisabled: busy });
  // Multi-step forms may remove the focused button. Keep Escape and Tab inside the drawer.
  useEffect(() => {
    if (document.activeElement === document.body && dialogRef.current?.isConnected) {
      dialogRef.current.focus({preventScroll:true});
    }
  }, [children, dialogRef]);

  const move = (step?: () => void) => {
    if (!step || busy || steppingDisabled) return;
    step();
    content.current?.scrollTo(0,0);
  };
  return <div className="ad-curtain" onClick={event => {
    if (!busy && event.target === event.currentTarget) onClose();
  }}>
    <aside ref={dialogRef} className="ad-drawer" data-wide={wide || undefined} role="dialog" tabIndex={-1} aria-modal="true" aria-labelledby={heading}
      onKeyDown={event => {
        if (event.defaultPrevented) return;
        onDialogKeyDown(event);
        if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
          (event.target as Element).closest('input, textarea, select, [contenteditable], audio, video, [role=slider]')) return;
        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
          event.preventDefault();
          move(event.key === 'ArrowLeft' ? previous : next);
        }
      }}>
      <header>
        <div aria-live="polite">
          {subtitle && <span>{subtitle}</span>}
          <h2 id={heading}>{title}</h2>
        </div>
        {extra}
        {previous || next ? <>
          <button type="button" className="ad-icon" aria-label={label ? label + ' précédent' : 'Précédent'} title="Précédent (←)"
            disabled={!previous || busy || steppingDisabled} onClick={() => move(previous)}><ChevronLeft size={16}/></button>
          <button type="button" className="ad-icon" aria-label={label ? label + ' suivant' : 'Suivant'} title="Suivant (→)"
            disabled={!next || busy || steppingDisabled} onClick={() => move(next)}><ChevronRight size={16}/></button>
        </> : null}
        <button type="button" className="ad-icon" data-modal-initial-focus="true" title="Fermer (Échap)"
          disabled={busy} aria-label="Fermer le détail" onClick={onClose}><X size={17}/></button>
      </header>
      <div ref={content} className="ad-drawer-body">{children}</div>
    </aside>
  </div>;
}
