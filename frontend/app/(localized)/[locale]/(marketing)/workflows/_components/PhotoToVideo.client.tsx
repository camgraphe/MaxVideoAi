'use client';

import Image from 'next/image';
import { useState, type CSSProperties } from 'react';
import { ArrowUpRight, ChevronsLeftRight } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import type { AppLocale } from '@/i18n/locales';

const labels = {
  en: {
    photo: 'Source photo', frame: 'Video frame', title: 'Drag to compare the photo and a frame from the video',
    photoAlt: 'A blue watch resting on a stand.',
    caption: 'A blue watch on a stand. A ring of light sweeps across the dial in the video.',
    guide: 'Image-to-video guide',
  },
  fr: {
    photo: 'Photo de départ', frame: 'Plan vidéo', title: 'Faites glisser pour comparer la photo et une image de la vidéo',
    photoAlt: 'Une montre bleue posée sur un socle.',
    caption: 'Une montre bleue sur un socle. Dans la vidéo, un anneau lumineux traverse le cadran.',
    guide: 'Animer une image',
  },
  es: {
    photo: 'Foto original', frame: 'Fotograma', title: 'Desliza para comparar la foto y un fotograma del video',
    photoAlt: 'Un reloj azul sobre una base.',
    caption: 'Un reloj azul sobre una base. En el video, un aro de luz recorre la esfera.',
    guide: 'Cómo animar una imagen',
  },
};

// Both stills belong to the same Wan 3 Prime watch example. No video on page load.
export function PhotoToVideo({ locale }: { locale: AppLocale }) {
  const [cut, setCut] = useState(43);
  const t = labels[locale];
  const sizes = '(min-width: 1280px) 605px, (min-width: 880px) 47vw, 94vw';
  return (
    <figure className="photo-workflow">
      <div className="photo-wipe" style={{ '--cut': cut + '%' } as CSSProperties}>
        <Image src="/media/mcp/project-demo/watch-wan-3-prime-poster.webp" alt={t.caption} sizes={sizes} fill />
        <Image src="/media/mcp/project-demo/watch-static.webp" alt={t.photoAlt} sizes={sizes} fill />
        <span>{t.photo}</span><span>{t.frame}</span>
        <i aria-hidden><ChevronsLeftRight size={22} /></i>
        <input type="range" min="0" max="100" value={cut} onChange={event => setCut(event.target.valueAsNumber)}
          aria-label={t.title} aria-valuetext={`${t.photo} ${cut}% · ${t.frame} ${100 - cut}%`} />
      </div>
      <figcaption>
        <span>Wan 3 Prime</span>
        <Link prefetch={false} href={{ pathname: '/ai-video-engines/best-for/[usecase]', params: { usecase: 'image-to-video' } }}>
          {t.guide} <ArrowUpRight size={15} aria-hidden />
        </Link>
      </figcaption>
    </figure>
  );
}
