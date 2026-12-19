import NextLink from 'next/link';
import { ArrowDown, ArrowRight, AudioLines, Plus } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { MiloModeComparison } from '@/components/milo/MiloModeComparison';
import type { StudioMarketingCopy } from '../_lib/studio-marketing-copy';
import { StudioCreditPacks } from './StudioCreditPacks';
import { StudioStarters } from './StudioStarters';
import { StudioStoryboard } from './StudioStoryboard.client';
import { StudioVideoComparison } from './StudioVideoComparison.client';
import { StudioShowcase } from './StudioShowcase.client';
import styles from './studio-director.module.css';

type Props = { copy: StudioMarketingCopy; entryHref: string };

export function StudioDirector({ copy, entryHref }: Props) {
  function entry(location: 'studio_hero' | 'studio_closing') {
    return <NextLink className={styles.cta} href={entryHref} prefetch={false}
      data-analytics-event="cta_click" data-analytics-cta-name="studio_open"
      data-analytics-cta-location={location} data-analytics-target-family="studio">
      {copy.primaryCta}<ArrowRight size={17} aria-hidden />
    </NextLink>;
  }

  return <div className={styles.page} data-studio-director="">
    <section className={styles.hero} aria-labelledby="studio-title">
      <div className={styles.pitch}>
        <p className={styles.label}><AudioLines size={20} aria-hidden/>MaxVideoAI Studio</p>
        <h1 id="studio-title">Make videos <em>by talking to Milo.</em></h1>
        <p className={styles.intro}>Start with an idea, a photo or a script. Milo helps you generate the shots, add sound and put it all together in one conversation.</p>
        <div className={styles.links}>{entry('studio_hero')}<a href="#workflow">How it works <ArrowDown size={15} aria-hidden/></a></div>
        <p className={styles.note}>Milo Lite is included. You approve the price before generating media.</p>
      </div>
      <StudioShowcase />
    </section>
    <StudioStarters locale="en" entryHref={entryHref} />
    <section className={styles.story} id="workflow" aria-labelledby="long-form">
      <StudioStoryboard />
      <div>
        <p className={styles.label}>YouTube &amp; longer videos</p>
        <h2 id="long-form">Plan your video, <em>scene by scene.</em></h2>
        <p>Share a topic or paste your script. Milo Standard can suggest a length, break the story into scenes and estimate the cost of each shot.</p>
        <p>For a longer YouTube video, start with a storyboard. Generate clips one chapter at a time and review them together on the timeline.</p>
        <NextLink className={styles.storyLink} href={`${entryHref}&starter=idea-board`} prefetch={false}
          data-analytics-event="cta_click" data-analytics-cta-name="studio_idea_board"
          data-analytics-cta-location="studio_storyboard" data-analytics-target-family="studio">
          Plan my storyboard <ArrowRight size={16} aria-hidden />
        </NextLink>
      </div>
    </section>
    <section className={styles.edit} id="change-a-shot" aria-labelledby="modify-title">
      <div>
        <p className={styles.label}>Editing in chat</p>
        <h2 id="modify-title">Change one shot. <em>Keep the rest.</em></h2>
        <p>Select a clip on the timeline or upload your own. Tell Milo what to change and what to keep. Add a reference photo if it helps.</p>
        <p>Ask for another take, trim a shot or turn down the music. You can pick up where you left off in the same conversation.</p>
        <NextLink className={styles.storyLink} href={`${entryHref}&starter=idea-modify`} prefetch={false}
          data-analytics-event="cta_click" data-analytics-cta-name="studio_idea_modify"
          data-analytics-cta-location="studio_comparison" data-analytics-target-family="studio">
          Modify a video <ArrowRight size={16} aria-hidden />
        </NextLink>
      </div>
      <StudioVideoComparison />
    </section>
    <section id="modes" className={styles.modes} aria-labelledby="mode-title">
      <p className={styles.label}>Milo modes</p>
      <h2 id="mode-title">Which Milo mode should I use?</h2>
      <MiloModeComparison locale="en" selected="Standard" />
      <StudioCreditPacks entryHref={entryHref} />
    </section>
    <section className={styles.faq} aria-labelledby="studio-faq">
      <h2 id="studio-faq">{copy.faq.title}</h2><div>
        {copy.faq.items.map(item => <details key={item.question}><summary>{item.question}<Plus size={19} aria-hidden/></summary><p>{item.answer}</p></details>)}
        <Link href="/ai-video-prompt-generator" locale="en" prefetch={false}>See how Milo writes prompts<ArrowRight size={16} aria-hidden/></Link>{' '}
        <Link href="/mcp" locale="en" prefetch={false}>Explore assistant connections<ArrowRight size={16} aria-hidden/></Link>
      </div>
    </section>
    <section className={styles.closing}><h2>Bring your idea to Studio.</h2>
      {entry('studio_closing')}<p className={styles.note}>{copy.accessNote}</p>
    </section>
  </div>;
}
