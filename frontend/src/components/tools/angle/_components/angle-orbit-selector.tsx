'use client';

import clsx from 'clsx';
import dynamic from 'next/dynamic';
import { useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import type { AngleToolNumericParams } from '@/types/tools-angle';
import type { AngleCopy } from '../_lib/angle-workspace-copy';
import { angleDisplaySource } from '../_lib/angle-source-image';
import { useLibraryDisplayAccess } from '@/hooks/useLibraryMediaAccess';
import { sanitizeParams } from '../_lib/angle-workspace-helpers';
import type { UploadedImage } from '../_lib/angle-workspace-types';

const AngleOrbitCanvas = dynamic(() => import('@/components/tools/AngleOrbitCanvas'), {
  ssr: false,
  loading: () => <div className="h-full w-full bg-[#f4f4f2]" aria-hidden="true" />,
});

export function AngleOrbitSelector({
  params,
  onParamsChange,
  generateBestAngles,
  onGenerateBestAnglesChange,
  supportsMultiOutput,
  sourceImage,
  copy,
}: {
  params: AngleToolNumericParams;
  onParamsChange: (next: AngleToolNumericParams) => void;
  generateBestAngles: boolean;
  onGenerateBestAnglesChange: (value: boolean) => void;
  supportsMultiOutput: boolean;
  sourceImage?: UploadedImage | null;
  copy: AngleCopy;
}) {
  const dragStateRef = useRef<{
    startX: number;
    startY: number;
    startRotation: number;
    startTilt: number;
  } | null>(null);
  const [dragging, setDragging] = useState(false);

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if ((event.target as Element).closest('button')) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragStateRef.current = {
      startX: event.clientX,
      startY: event.clientY,
      startRotation: params.rotation,
      startTilt: params.tilt,
    };
    setDragging(true);
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!dragStateRef.current) return;
    const dx = event.clientX - dragStateRef.current.startX;
    const dy = event.clientY - dragStateRef.current.startY;
    onParamsChange(
      sanitizeParams({
        rotation: dragStateRef.current.startRotation - dx * 0.55,
        tilt: dragStateRef.current.startTilt + dy * 0.18,
        zoom: params.zoom,
      })
    );
  };

  const handlePointerUp = () => {
    dragStateRef.current = null;
    setDragging(false);
  };

  const nudge = (deltaRotation: number, deltaTilt: number) => {
    onParamsChange(
      sanitizeParams({
        rotation: params.rotation + deltaRotation,
        tilt: params.tilt + deltaTilt,
        zoom: params.zoom,
      })
    );
  };

  const { access, retired } = useLibraryDisplayAccess(sourceImage ?? {});
  const source = sourceImage && !retired ? angleDisplaySource(sourceImage, access) : undefined;
  const privateSource = Boolean(sourceImage?.readAccessRef || sourceImage?.readAccessOwnerId);
  const texture = useMemo(() => source ? {
    url: source, width: sourceImage?.width, height: sourceImage?.height, privateSource,
  } : null, [source, sourceImage?.width, sourceImage?.height, privateSource]);
  return (
    <div className="min-w-0">
      <h2 className="mb-3 text-base font-semibold text-text-primary">{copy.orbitTitle}</h2>

      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className={clsx(
          'relative mx-auto w-full max-w-[360px] touch-none select-none overflow-hidden rounded-lg bg-[#f4f4f2]',
          dragging ? 'cursor-grabbing' : 'cursor-grab'
        )}
      >
        <div className="pointer-events-none relative mx-auto aspect-[4/3] w-full overflow-hidden rounded-lg">
          <AngleOrbitCanvas params={params} sourceImage={texture} generateBestAngles={generateBestAngles} />

          <button
            type="button"
            className="pointer-events-auto absolute left-1/2 top-2 -translate-x-1/2 rounded-full border border-border bg-surface/90 size-8 text-xs text-text-primary hover:bg-surface disabled:opacity-30"
            aria-label={copy.up}
            disabled={generateBestAngles}
            onClick={() => nudge(0, -4)}
          >
            ▲
          </button>
          <button
            type="button"
            className="pointer-events-auto absolute left-2 top-1/2 -translate-y-1/2 rounded-full border border-border bg-surface/90 size-8 text-xs text-text-primary hover:bg-surface disabled:opacity-30"
            aria-label={copy.left}
            onClick={() => nudge(12, 0)}
          >
            ◀
          </button>
          <button
            type="button"
            className="pointer-events-auto absolute right-2 top-1/2 -translate-y-1/2 rounded-full border border-border bg-surface/90 size-8 text-xs text-text-primary hover:bg-surface disabled:opacity-30"
            aria-label={copy.right}
            onClick={() => nudge(-12, 0)}
          >
            ▶
          </button>
          <button
            type="button"
            className="pointer-events-auto absolute bottom-2 left-1/2 -translate-x-1/2 rounded-full border border-border bg-surface/90 size-8 text-xs text-text-primary hover:bg-surface disabled:opacity-30"
            aria-label={copy.down}
            disabled={generateBestAngles}
            onClick={() => nudge(0, 4)}
          >
            ▼
          </button>
        </div>
      </div>

      <p className="mt-3 text-xs leading-5 text-text-secondary">{copy.orbitHint}</p>
      <label className={clsx('mt-3 flex items-center gap-2 text-sm', !supportsMultiOutput ? 'text-text-muted' : 'text-text-secondary')}>
        <input
          type="checkbox"
          className="h-4 w-4 shrink-0 rounded border-border accent-brand"
          checked={generateBestAngles}
          disabled={!supportsMultiOutput}
          onChange={(event) => {
            const nextChecked = event.target.checked;
            onGenerateBestAnglesChange(nextChecked);
            if (nextChecked) {
              onParamsChange(
                sanitizeParams({
                  rotation: params.rotation,
                  tilt: 0,
                  zoom: params.zoom,
                })
              );
            }
          }}
        />
        {copy.bestAngles}
      </label>
    </div>
  );
}
