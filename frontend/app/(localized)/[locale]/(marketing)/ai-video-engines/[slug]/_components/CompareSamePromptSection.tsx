import { ArrowUpRight, ChevronDown, Link2, TextQuote } from 'lucide-react';
import { CopyPromptButton } from '@/components/CopyPromptButton';
import { PublicVideoPlayer } from '@/components/media/PublicVideoPlayer.client';
import type { AppLocale } from '@/i18n/locales';
import { buildPublicVideoPosterUrl } from '@/lib/media-helpers';
import { galleryWatchPath } from '@/lib/examples/gallery-watch-path';
import {
  samePromptAnchor,
  samePromptClipFacts,
  samePromptExampleNote,
  samePromptText,
} from '../_lib/compare-same-prompt-copy';
import type { SamePromptCase, SamePromptClip } from '../_lib/compare-same-prompt-data';
import { CompareAdditionalExamples, ComparePairPlayer } from './ComparePairPlayer.client';

function Clip({ clip, locale }: { clip: SamePromptClip; locale: AppLocale }) {
  const copy = samePromptText[locale];
  const date = clip.createdAt
    ? new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(clip.createdAt))
    : null;

  return (
    <figure>
      <p>{clip.model}</p>
      <div className="compare-screen">
        <PublicVideoPlayer
          className="h-full w-full object-contain"
          src={clip.videoUrl}
          poster={buildPublicVideoPosterUrl(clip.posterUrl)}
          title={`${copy.render} · ${clip.model}`}
          locale={locale}
          deferPoster
        />
      </div>
      <figcaption>
        <p>{samePromptClipFacts(clip, locale).join(' · ')}</p>
        {clip.createdAt && date && (
          <p>{copy.generated} <time dateTime={clip.createdAt}>{date}</time></p>
        )}
        <a href={galleryWatchPath(clip.id)} aria-label={`${copy.source} · ${clip.model}`}>
          {copy.source}<ArrowUpRight size={14} aria-hidden />
        </a>
      </figcaption>
    </figure>
  );
}

function Example({ example, locale }: { example: SamePromptCase; locale: AppLocale }) {
  const copy = samePromptText[locale];
  const anchor = samePromptAnchor(example.promptHash);
  const promptId = `${anchor}-text`;
  const note = samePromptExampleNote(example, locale);
  const portrait = example.clips.every(clip => clip.aspectRatio === '9:16');
  return (
    <article id={anchor} className="compare-screening scroll-mt-24">
      {note && (
        <header>
          <h3>{note.title}</h3>
          <p>{note.observation}</p>
        </header>
      )}
      <ComparePairPlayer key={example.clips.map(clip => clip.id).join('/')} locale={locale} portrait={portrait}>
        {example.clips.map(clip => <Clip key={clip.id} clip={clip} locale={locale} />)}
      </ComparePairPlayer>
      <div className="compare-transcript">
        <details>
          <summary>
            <TextQuote size={17} aria-hidden />{copy.prompt}<ChevronDown size={16} aria-hidden />
            <span aria-hidden>{example.prompt.slice(0, 180)}{example.prompt.length > 180 && '…'}</span>
          </summary>
          <blockquote id={promptId} dir="auto">{example.prompt}</blockquote>
          <CopyPromptButton promptElementId={promptId}
            copyLabel={{ en: 'Copy prompt', fr: 'Copier le prompt', es: 'Copiar prompt' }[locale]}
            copiedLabel={{ en: 'Copied', fr: 'Copié', es: 'Copiado' }[locale]} />
        </details>
        <a href={`#${anchor}`}><Link2 size={16} aria-hidden />{copy.link}</a>
      </div>
    </article>
  );
}

export function CompareSamePromptSection({ cases, locale }: { cases: SamePromptCase[]; locale: AppLocale }) {
  const [first, ...others] = cases;
  if (!first) return null;
  const copy = samePromptText[locale];
  return (
    <section id="same-prompt" aria-labelledby="same-prompt-heading" className="compare-cinema scroll-mt-24">
      <div className="compare-cinema-intro">
        <h2 id="same-prompt-heading" className="compare-chapter">{copy.heading}</h2>
        <p className="compare-summary">{copy.intro}</p>
      </div>
      <Example example={first} locale={locale} />
      {others.length > 0 && (
        <CompareAdditionalExamples>
          <summary>{copy.more(others.length)}<ChevronDown size={18} aria-hidden /></summary>
          {others.map(example => <Example key={example.promptHash} example={example} locale={locale} />)}
        </CompareAdditionalExamples>
      )}
    </section>
  );
}
