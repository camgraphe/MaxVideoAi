import Image from 'next/image';
import { isOptimizablePublicMediaUrl } from '@/lib/media-helpers';

type Props = { src: string; alt: string; thumbnail?: boolean };

// Only the public story covers can use responsive variants. Local review,
// signed and unknown sources must keep their exact URL.
export function StoryPoster({ src, alt, thumbnail = false }: Props) {
  const publicCover = src === '/assets/model-examples/magi-2/vesper-market-v2.webp'
    || /^\/assets\/(?:model-examples\/seedance-2-5-flash|home-cinema)\/[a-f0-9]{64}\.webp$/.test(src)
    || isOptimizablePublicMediaUrl(src);
  return (
    <Image
      src={src}
      alt={alt}
      width={thumbnail ? 100 : 960}
      height={thumbnail ? 64 : 540}
      sizes={thumbnail
        // Five equal buttons share a row with four 8px gaps and 16px page gutters on phones.
        ? '(max-width: 970px) calc(20vw - 12.8px), (max-width: 1328px) 8vw, 110px'
        : '(max-width: 970px) 94vw, (max-width: 1328px) 60vw, 810px'}
      loading="lazy"
      fetchPriority="low"
      unoptimized={!publicCover}
    />
  );
}
