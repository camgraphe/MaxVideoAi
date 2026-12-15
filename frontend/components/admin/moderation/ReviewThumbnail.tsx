import Image from 'next/image';
import { AudioLines, ImageOff, Play } from 'lucide-react';
import { moderationOutputs } from '@/lib/admin/moderation-media';
import { isPlaceholderMediaUrl } from '@/lib/media';
import type { ModerationVideo, ModerationSurface } from './moderation-types';

export function ReviewThumbnail({ item, surface, table }: { item: ModerationVideo; surface: ModerationSurface; table?: boolean }) {
  const outputs = moderationOutputs(item, surface);
  const first = outputs[0];
  const poster = first?.thumbUrl ?? (item.thumbUrl && !isPlaceholderMediaUrl(item.thumbUrl) ? item.thumbUrl : undefined);
  const image = first?.kind === 'image' ? poster ?? first.previewUrl ?? first.url : poster;
  const seconds = Math.round(first?.durationSec ?? item.durationSec ?? 0);
  return <span className="review-thumbnail">
    {first?.kind === 'audio' ? <AudioLines size={table ? 18 : 30} strokeWidth={1.5}/> :
      first?.kind === 'video' && (table || !poster) ?
        <video muted playsInline src={first.url} poster={poster} preload="none" aria-hidden="true"/> :
      image ? <Image fill src={image} alt="" unoptimized loading="lazy" sizes={table ? '76px' : '180px'}/> :
      <ImageOff size={17} aria-label="Pas de miniature"/>}
    {first?.kind === 'video' && !table ? <Play className="review-play" fill="currentColor" size={15}/> : null}
    {!table && seconds > 0 && first?.kind !== 'image' ? <small>{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}</small> : null}
    {outputs.length > 1 ? <small>× {outputs.length}</small> : null}
  </span>;
}
