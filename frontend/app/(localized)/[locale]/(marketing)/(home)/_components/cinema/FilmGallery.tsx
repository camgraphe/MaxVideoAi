import type { AppLocale } from '@/i18n/locales';
import { Link } from '@/i18n/navigation';
import films from '@/config/magi-2-reviewed-films.json';
import { getPublicVideosByIds } from '@/server/videos';
import { magiDisplayCut, matchesMagiCopy } from '@/server/magi-2-publications';
import { buildExampleReel } from './reel';
import { words } from './locale';
import { Path } from './Paths';
import { Gallery } from './Gallery.client';
import { buildStories, vesperPair, type Story } from './stories';

const families = [
  ['magi', 'MAGI-2'], ['seedance', 'Seedance'], ['happywan', 'HappyWan'], ['wan', 'Wan'], ['kling', 'Kling'],
  ['hailuo', 'MiniMax'], ['veo', 'Veo'], ['ltx', 'LTX'], ['happy-horse', 'Happy Horse'], ['grok', 'Grok Imagine Video'], ['flux', 'FLUX'],
];

const editions = [
  ['happywan-the-wrong-roar', 'The Wrong Roar', 'HappyWan', 'h7', 27],
  ['happywan-soft-capture', 'Soft Capture', 'HappyWan', 'h3', 45],
  ['seedance-2-5-california-pop-cursor-ad', 'California Pop', 'Seedance 2.5', 'california-pop', 30],
] as const;

export function loadStoryMedia(demos: boolean) {
  const sources = { references: films.watch, image: films.greenhouse, video: films.vesper };
  return getPublicVideosByIds(Object.values(sources).map(source => source.id)).then(records => {
    const media: StoryClips = {};
    for (const [key, film] of Object.entries(sources)) {
      const row = records.get(film.id);
      if (row?.engineId !== 'magi-2' || !row.videoUrl || !row.thumbUrl) continue;
      const cut = key === 'video' && magiDisplayCut(row.videoUrl);
      if (!cut && !matchesMagiCopy(film, row.videoUrl)) continue;
      if (key === 'video' && !cut) continue;
      const stills = film.inputs.filter(input => input.ext !== 'mp4')
        .map(input => `https://media.maxvideoai.com/marketing-media/${film.copyId}/${input.sha256}.${input.ext}`);
      const pair = demos && cut && cut.sha256 === vesperPair.result &&
        film.inputs.some(input => input.ext === 'mp4' && input.sha256 === vesperPair.source);
      media[key] = pair ? { ...vesperPair.media, stills } : {
        cover: cut ? '/assets/model-examples/magi-2/vesper-market-v2.webp' : row.thumbUrl, clip: row.videoUrl, stills,
      };
    }
    return media;
  }).catch(() => ({}));
}

type StoryClips = Record<string, Pick<Story, 'cover' | 'clip' | 'stills' | 'editedPoster' | 'thumb'>>;

export function FilmGallery({ locale, preview, media = {}, demos }: {
  locale: AppLocale; preview: string | null; media?: StoryClips; demos: boolean;
}) {
  const t = words(locale);
  const watch = (preview ? 'https://maxvideoai.com' : '') + '/video/';
  const items = buildStories(locale, preview, demos).map(story =>
    story.engine === 'magi-2' && story.watch ? { ...story, ...media[story.key] } : story);
  const featured = (
    <div className="mv-features">
      {editions.map(([slug, title, model, image, duration]) => (
        <a href={watch + slug} key={slug}>
          {preview && <img loading="lazy" src={`${preview}/the-last-elevator/clips/reel/${image}.webp`} alt="" aria-hidden="true" />}
          <small>{model} · {duration} s</small><strong>{title} ↗</strong>
        </a>
      ))}
      <a href={watch + 'magi-2-the-leap'}><small>MAGI-2 · 10 s</small>The Leap ↗</a>
      {items.filter(story => story.engine === 'magi-2').map(story =>
        <a href={story.watch} key={story.key}><small>MAGI-2 · {story.seconds} s</small>{story.title} ↗</a>)}
      <a href={watch + 'kling-4-character-reference-the-next-one'}>The Next One ↗</a>
      <a href={watch + 'seedance-2-0-fast-space-dog-red-button-example-d17b4c77'}>Don’t Press the Button ↗</a>
      <Link prefetch={false} href={{ pathname: '/examples', hash: 'character-studio' }}>Character Studio ↗</Link>
    </div>
  );
  const directory = (
    <>
      <div className="mv-features">
        {buildExampleReel(locale, preview).map(item =>
          <a key={item.id} href={item.watch}><img loading="lazy" src={item.poster} alt="" aria-hidden="true" />
            <small>{item.name} · {item.duration} s</small><strong>{item.title} ↗</strong></a>)}
      </div>
      <div className="mv-families">
        {families.map(([slug, family]) =>
          <Path className="mv-under" locale={locale} href={'/examples/'+slug} key={slug}
            data-analytics-event="example_category_click" data-analytics-cta-location="examples_preview_cta"
            data-analytics-cta-name={slug} data-analytics-target-family="examples">{family}</Path>)}
        <Link prefetch={false} className="mv-inline" href="/examples">{t('See all films', 'Tous les films', 'Todos los videos')} ↗</Link>
      </div>
    </>
  );
  return <Gallery locale={locale} stories={items} featured={featured} families={directory} />;
}
