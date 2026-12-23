'use client';

import Image from 'next/image';
import type { AngleToolNumericParams } from '@/types/tools-angle';
import { ANGLE_ORBIT_ASSETS } from '../landing/angle-landing-assets';
import { ANGLE_ORBIT_VIEW_IDS } from '../landing/angle-orbit-state';
import { ANGLE_SHOTS, angleExample, sameAngle } from '../_lib/angle-shot-presets';
import type { AngleCopy } from '../_lib/angle-workspace-copy';

export function AngleShotExplorer({ copy, params, onChooseShot, compact = false, guestExample }: {
  copy: AngleCopy;
  params: AngleToolNumericParams;
  onChooseShot: (value: AngleToolNumericParams) => void;
  compact?: boolean;
  guestExample: boolean;
}) {
  const shot = angleExample(params);
  const preset = sameAngle(params, shot);
  return (
    <section data-angle-explorer className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className={compact ? 'text-base font-semibold' : 'text-2xl font-semibold tracking-tight'}>{copy.explorer}</h2>
        <span className="text-xs text-text-secondary">{copy.illustration}</span>
      </div>
      {!compact && (
        <div className="relative aspect-[3/2] overflow-hidden rounded-xl bg-bg">
          <Image src={ANGLE_ORBIT_ASSETS.hero[shot]} alt={copy[shot]} fill
            sizes="(min-width: 1540px) 735px, (min-width: 1024px) 48vw, 94vw"
            loading="eager" className="object-cover" />
          {!preset && <div className="absolute bottom-3 left-3 rounded bg-black/70 px-2 py-1 text-xs text-white">{copy.custom}</div>}
        </div>
      )}
      <div className="grid grid-cols-4 gap-2 sm:gap-3" role="group" aria-label={copy.explorer}>
        {ANGLE_ORBIT_VIEW_IDS.map(key => (
          <button type="button" key={key} data-angle-preset={key} aria-pressed={preset && shot === key}
            onClick={() => onChooseShot(ANGLE_SHOTS[key])}
            className="group min-w-0 rounded-lg text-center text-xs text-text-secondary focus-visible:outline-offset-4 aria-pressed:font-semibold aria-pressed:text-text-primary sm:text-sm">
            <span className="relative mb-2 block aspect-[3/2] overflow-hidden rounded-md bg-bg ring-offset-2 ring-offset-surface group-hover:ring-1 group-hover:ring-text-secondary group-aria-pressed:ring-2 group-aria-pressed:ring-brand">
              <Image src={ANGLE_ORBIT_ASSETS.hero[key]} alt="" fill sizes="(min-width: 1024px) 12vw, 21vw" className="object-cover" />
            </span>
            <span className="block min-h-8 [overflow-wrap:anywhere] lg:min-h-5">{copy[key]}</span>
          </button>
        ))}
      </div>
      <p className="text-sm leading-relaxed text-text-secondary">
        {!preset && <>{copy.nearest} </>}{copy.applyView}{guestExample && <> {copy.own}</>}
      </p>
    </section>
  );
}
