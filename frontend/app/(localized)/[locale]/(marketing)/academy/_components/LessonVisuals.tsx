import Image from 'next/image';
import type { AppLocale } from '@/i18n/locales';
import { detailUrl, stepVisuals } from '@/lib/academy/visuals';
import { academyCopy } from '@/lib/academy/copy';
import { Screenshot } from './Screenshot.client';

const audio = { en: 'Sound', fr: 'Son', es: 'Sonido' };

export function LessonVisuals({ id, step, locale }: { id: string; step: number; locale: AppLocale }) {
  return stepVisuals(id, step, locale).map((item, index) => {
    const key = 'illustration-' + step + '-' + index;
    if (item.type === 'capture') {
      return <Screenshot key={key} id={key} locale={locale}
        views={item.items.map(view => ({ ...view, file: detailUrl(view.file) }))} />;
    }
    const description = key + '-caption';
    if (item.type === 'audio') {
      return (
        <figure key={key} className="academy-recording">
          <figcaption><strong id={key}>{item.title}</strong><span id={description}>{item.caption}</span></figcaption>
          <audio controls preload="none" aria-labelledby={key} aria-describedby={description} src={detailUrl(item.file)} />
          <details>
            <summary>{item.instrumental ? audio[locale] : academyCopy[locale].transcript}</summary>
            <div lang={item.instrumental ? locale : 'en'}>{item.transcript}</div>
          </details>
        </figure>
      );
    }
    if (item.type === 'study') {
      // Both versions are in one silent file so seeking never loses synchronization.
      return (
        <figure key={key} className="academy-comparison">
          <div className="academy-pair"><strong>{item.left}</strong><strong>{item.right}</strong></div>
          <video aria-label={item.alt} aria-describedby={description} width={1280} height={720} controls playsInline muted
            preload="none" poster={detailUrl(item.poster)} src={detailUrl(item.movie)} />
          <figcaption id={description}>{item.caption}</figcaption>
        </figure>
      );
    }
    const [width, height] = item.ratio.split('/').map(unit => Number(unit) * 60);
    return (
      <figure key={key} className="academy-comparison">
        <div className="academy-pair" data-wide={width > height || undefined}>
          <div>
            <strong>{item.left}</strong>
            {item.leftMovie ? (
              <video aria-label={item.stillAlt} aria-describedby={description} width={width} height={height} controls
                playsInline preload="none" poster={detailUrl(item.still)} src={detailUrl(item.leftMovie)} />
            ) : (
              <Image unoptimized loading="lazy" decoding="async" width={width} height={height}
                alt={item.stillAlt} src={detailUrl(item.still)} />
            )}
          </div>
          <div>
            <strong>{item.right}</strong>
            <video aria-label={item.alt} aria-describedby={description} width={width} height={height} controls
              playsInline preload="none" poster={detailUrl(item.poster)} src={detailUrl(item.movie)} />
          </div>
        </div>
        <figcaption id={description}>{item.caption}</figcaption>
      </figure>
    );
  });
}
