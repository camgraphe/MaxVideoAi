'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

export type RailLabels = { previous: string; next: string };

export function HubRail({ labels, children, title }: {
  labels: RailLabels;
  children: ReactNode;
  title?: string;
}) {
  const track = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ start: true, end: false });
  useEffect(() => {
    const row = track.current;
    if (!row) return;
    const update = () => {
      const start = row.scrollLeft < 2;
      const end = row.scrollLeft + row.clientWidth >= row.scrollWidth - 2;
      setEdges(previous => previous.start === start && previous.end === end ? previous : { start, end });
    };
    const observer = new ResizeObserver(update);
    observer.observe(row);
    for (const child of row.children) observer.observe(child);
    row.addEventListener('scroll', update, { passive: true });
    update();
    return () => {
      observer.disconnect();
      row.removeEventListener('scroll', update);
    };
  }, []);

  const step = (direction: number) => {
    const row = track.current;
    if (!row) return;
    const offset = title && row.children.length > 1
      ? row.children[1].getBoundingClientRect().left - row.children[0].getBoundingClientRect().left
      : row.clientWidth * 0.75;
    row.scrollBy({ left: direction * offset });
  };
  return (
    <div className={title ? 'hub-rail hub-reel' : 'hub-rail hub-modes'}>
      {title && <h2>{title}</h2>}
      <div ref={track} className="hub-track">{children}</div>
      {!(edges.start && edges.end) && (
        <div className="hub-rail-controls">
          <button type="button" disabled={edges.start} aria-label={labels.previous} onClick={() => step(-1)}><ChevronLeft /></button>
          <button type="button" disabled={edges.end} aria-label={labels.next} onClick={() => step(1)}><ChevronRight /></button>
        </div>
      )}
    </div>
  );
}
