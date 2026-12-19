import { academyCopy } from '@/lib/academy/copy';
import NextLink from 'next/link';
import { studioGuide } from '@/lib/academy/entry-links';
import { ArrowDown, ArrowRight, AudioLines, Plus } from 'lucide-react';
import type { AppLocale } from '@/i18n/locales';
import { localizePathFromEnglish } from '@/lib/i18n/paths';
import { studioStarterId, type StudioEntryId } from '@/lib/studio/studio-starters';
import { studioDirectorCopy } from '../_lib/studio-director-copy';
import { MiloModeComparison } from '@/components/milo/MiloModeComparison';
import type { StudioMarketingCopy } from '../_lib/studio-marketing-copy';
import { MiloCreditOffer } from '@/components/marketing/MiloCreditOffer';
import { StudioStarters } from './StudioStarters';
import { StudioStoryboard } from './StudioStoryboard.client';
import { StudioVideoComparison } from './StudioVideoComparison.client';
import { StudioFilmGroup, StudioShowcase, StudioShortFilm } from './StudioShowcase.client';
import styles from './studio-director.module.css';

type Props = { copy: StudioMarketingCopy; entryHref: string; locale: AppLocale };

export function StudioDirector({ copy, entryHref, locale }: Props) {
  const d = studioDirectorCopy(locale);

  function guide(id: Parameters<typeof studioGuide>[1]) {
    const lesson = studioGuide(locale, id);
    return lesson && <div className={styles.guide} data-academy-guides="studio">
      <NextLink href={lesson.href} prefetch={false}>{academyCopy[locale].lesson} · {lesson.title}</NextLink>
    </div>;
  }

  function fromIdea(id: StudioEntryId, location: string, label: string) {
    return <NextLink className={styles.storyLink} href={`${entryHref}&starter=${studioStarterId(id)}`} prefetch={false}
      data-analytics-event="cta_click" data-analytics-cta-name={`studio_idea_${id}`}
      data-analytics-cta-location={location} data-analytics-target-family="studio">
      {label} <ArrowRight size={16} aria-hidden />
    </NextLink>;
  }

  function entry(location: 'studio_hero' | 'studio_closing') {
    return <NextLink className={styles.cta} href={entryHref} prefetch={false}
      data-analytics-event="cta_click" data-analytics-cta-name="studio_open"
      data-analytics-cta-location={location} data-analytics-target-family="studio">
      {copy.primaryCta}<ArrowRight size={17} aria-hidden />
    </NextLink>;
  }

  return <StudioFilmGroup>
    <section className={styles.hero} aria-labelledby="studio-title">
      <div className={styles.pitch}>
        <p className={styles.label}><AudioLines size={20} aria-hidden/>MaxVideoAI Studio</p>
        <h1 id="studio-title">{d.hero[0]} <em>{d.hero[1]}</em></h1>
        <p className={styles.intro}>{d.intro}</p>
        <div className={styles.links}>{entry('studio_hero')}<a href="#workflow">{d.how} <ArrowDown size={15} aria-hidden/></a></div>
        <p className={styles.note}>{d.note}</p>
      </div>
      <StudioShowcase locale={locale} />
    </section>
    <StudioStarters locale={locale} entryHref={entryHref} />
    <section className={styles.story} id="workflow" aria-labelledby="long-form">
      <StudioStoryboard locale={locale} />
      <div>
        <p className={styles.label}>{d.workflow}</p>
        <h2 id="long-form">{d.longTitle[0]} <em>{d.longTitle[1]}</em></h2>
        <p>{d.outline}</p>
        <p>{d.shots}</p>
        {fromIdea('board', 'studio_storyboard', d.board)}
        {guide('48')}
      </div>
    </section>
    <section className={styles.edit} id="change-a-shot" aria-labelledby="modify-title">
      <div>
        <p className={styles.label}>{d.edit}</p>
        <h2 id="modify-title">{d.editTitle[0]} <em>{d.editTitle[1]}</em></h2>
        <p>{d.change}</p>
        <p>{d.resume}</p>
        <div className={styles.editActions}>
          {fromIdea('edit', 'studio_edit', d.assemble)}
          {fromIdea('modify', 'studio_comparison', d.modify)}
        </div>
        {guide('35')}
      </div>
      <StudioVideoComparison locale={locale} />
    </section>
    <section className={styles.shorts} id="films">
      <article id="website-to-video">
        <StudioShortFilm locale={locale} file="let-them-hear-it" />
        <h2>{d.adTitle[0]} <em>{d.adTitle[1]}</em></h2>
        <p>{d.ad}</p>
        {fromIdea('site', 'studio_website', d.pitch)}
        {guide('46')}
      </article>
      <article id="music-video">
        <StudioShortFilm locale={locale} file="keep-it-down-live" />
        <h2>{d.musicTitle[0]} <em>{d.musicTitle[1]}</em></h2>
        <p>{d.music}</p>
        {fromIdea('music', 'studio_music', d.song)}
        {guide('47')}
      </article>
    </section>
    <section id="modes" className={styles.modes} aria-labelledby="mode-title">
      <p className={styles.label}>{d.modes}</p>
      <h2 id="mode-title">{d.title}</h2>
      <MiloModeComparison locale={locale} selected="Standard" />
      <MiloCreditOffer location="studio_modes" locale={locale} />
    </section>
    <section className={styles.faq} id="faq" aria-labelledby="studio-faq">
      <h2 id="studio-faq">{copy.faq.title}</h2>
      <div>
        {copy.faq.items.map(item => <details key={item.question}>
          <summary>{item.question}<Plus size={19} aria-hidden/></summary>
          <p>{item.answer}</p>
          {item.guide && <NextLink href={localizePathFromEnglish(locale, item.guide.path)} prefetch={false}>
            {item.guide.label}<ArrowRight size={15} aria-hidden/>
          </NextLink>}
        </details>)}
        <div className={styles.moreLinks}>
          <NextLink href={localizePathFromEnglish(locale, '/ai-video-prompt-generator')} prefetch={false}>{d.prompt}<ArrowRight size={16} aria-hidden/></NextLink>
          <NextLink href={localizePathFromEnglish(locale, '/mcp')} prefetch={false}>{d.mcp}<ArrowRight size={16} aria-hidden/></NextLink>
        </div>
        {guide('32')}
      </div>
    </section>
    <section className={styles.closing}><h2>{d.closing}</h2>
      {entry('studio_closing')}<p className={styles.note}>{copy.accessNote}</p>
    </section>
  </StudioFilmGroup>;
}
