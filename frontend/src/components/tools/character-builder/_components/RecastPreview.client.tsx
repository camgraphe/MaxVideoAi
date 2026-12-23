'use client';
/* eslint-disable @next/next/no-img-element */

import Image from 'next/image';
import type { StudioCopy } from '../_lib/character-studio-copy';
import type { RecastImage } from '../_lib/recast-submit';
import type { RecastTrack } from './useRecastTrack';
import { recastMethodCopy } from '../_lib/recast-method-copy';
import { RecastPassagePlayer } from './CharacterStudioRecastPassage.client';

type Props = {
  copy: StudioCopy;
  portrait: RecastImage | null;
  product: RecastImage | null;
  video: RecastTrack | null;
  prompt: string;
  onDirection: (text: string) => void;
  disabled: boolean;
};

export function RecastIllustration({ copy, onDirection, disabled, prompt, compact }: Pick<Props, 'copy' | 'onDirection' | 'disabled' | 'prompt'> & { compact?: boolean }) {
  const text = recastMethodCopy(copy.recastLocale);
  const added = prompt === text.direction;
  return (
    <div className={compact ? 'mb-3 lg:hidden' : 'flex min-h-0 flex-1 flex-col gap-5'}>
      <div className={`relative overflow-hidden rounded-xl bg-bg ${compact ? 'aspect-[2.4/1]' : 'min-h-28 flex-1'}`}>
        <Image src="/assets/tools/atelier-v1/encore.webp" fill sizes="(max-width: 1023px) 90vw, 65vw"
          className="object-cover object-center" alt={text.title} priority={!compact} />
      </div>
      <div className={`flex items-center gap-4 ${compact ? 'mt-2 justify-between' : 'flex-wrap'}`}>
        {!compact && <Image src="/assets/tools/atelier-v1/casting.webp" width={1120} height={630} sizes="260px"
          className="w-[30%] max-w-64 rounded-xl" alt="" loading="eager" />}
        <div>
          <p className="text-xs text-text-secondary">{text.example}</p>
          {!compact && <h3 className="mt-1 text-xl font-bold tracking-tight">{text.title}</h3>}
          {!compact && <p className="mt-1 max-w-[52ch] text-sm leading-5 text-text-secondary">{text.direction}</p>}
          {!compact && (!prompt.trim() || added) && <button type="button" className="mt-3 min-h-9 rounded-lg border border-border px-3 text-xs font-medium hover:bg-bg disabled:opacity-70"
            disabled={disabled || added} onClick={() => onDirection(text.direction)}>{added ? text.used : text.try}</button>}
        </div>
        {compact && !prompt.trim() && <button type="button" disabled={disabled} onClick={() => onDirection(text.direction)}
          className="min-h-9 text-xs font-semibold underline underline-offset-4">{text.try}</button>}
      </div>
    </div>
  );
}

export function RecastPreview(props: Props) {
  const { copy, video, portrait, product } = props;
  const text = recastMethodCopy(copy.recastLocale);
  return (
    <section className="hidden min-h-0 min-w-0 flex-col gap-4 overflow-y-auto rounded-2xl border border-border bg-surface p-5 lg:flex">
      <h2 className="text-xl font-bold tracking-tight">{video ? copy.recastPreview : portrait ? text.cast : text.preview}</h2>
      {video?.range ? (
        <div className="flex min-h-0 flex-1 items-center justify-center">
          <RecastPassagePlayer kind="video" track={video} label={copy.recastPreview} className="max-h-full max-w-full rounded-xl bg-black" />
        </div>
      ) : video ? (
        <p role="status" className="m-auto text-sm text-text-secondary">{video.originalSeconds ? copy.passageNeeded : copy.readDuration}</p>
      ) : !portrait && !product ? (
        <RecastIllustration {...props} />
      ) : null}
      {(portrait || product) && (
        <div className={`flex min-w-0 items-center justify-center gap-4 ${video ? 'h-24' : 'min-h-0 flex-1'}`}>
          {[portrait, product].map((image, i) => image && (
            <figure key={i} className="flex h-full min-w-0 flex-col gap-2">
              <img src={image.url} alt={image.name} className="min-h-0 flex-1 rounded-xl bg-bg object-contain" />
              <figcaption className="truncate text-center text-xs text-text-secondary">{image.name}</figcaption>
            </figure>
          ))}
        </div>
      )}
    </section>
  );
}
