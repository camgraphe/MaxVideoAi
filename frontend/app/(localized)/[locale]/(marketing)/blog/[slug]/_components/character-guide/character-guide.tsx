import type { ReactNode } from 'react';
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  CirclePlay,
  Lightbulb,
  Quote,
  ScanFace,
  UserRoundPlus,
} from 'lucide-react';
import type { AppLocale } from '@/i18n/locales';
import type { ContentEntry } from '@/lib/content/markdown';
import { localizePathFromEnglish } from '@/lib/i18n/paths';
import { en } from './en';
import { fr } from './fr';
import { es } from './es';
import { Deck, Film, Frames, Listen, Pictures, Prompt } from './controls.client';
import { Comparison } from './comparison.client';
import { Models } from './models.client';
import s from './guide.module.css';

const copy = { en, fr, es };
const sections = ['portrait', 'looks', 'switch', 'models', 'reuse', 'films', 'repair', 'trouble'];
const base = '/assets/blog/sol/';
const builder = '/app/tools/character-builder';

function Text({ children }: { children: string }) {
  return <p>{children.split('**').map((part, i) => (i % 2 ? <strong key={i}>{part}</strong> : part))}</p>;
}

function Steps({ items }: { items: string[][] }) {
  return (
    <ol className={s.steps}>
      {items.map(([heading, body], i) => (
        <li key={heading}>
          <span>{i + 1}</span>
          <h3>{heading}</h3>
          <Text>{body}</Text>
        </li>
      ))}
    </ol>
  );
}

function Heading({ index, children }: { index: number; children: string }) {
  return (
    <h2 id={sections[index] + '-heading'}>
      <span aria-hidden>0{index + 1}</span>
      {children}
    </h2>
  );
}

export function CharacterGuide({
  locale,
  post,
  byline,
  content,
}: {
  locale: AppLocale;
  post: ContentEntry;
  byline: ReactNode;
  content: string;
}) {
  const c = copy[locale];
  const walk = post.walkthrough!;
  const [start, end] = post.title.split(c.accent);
  const local = (path: string) => localizePathFromEnglish(locale, path);
  const pictures = (names: string[], captions: string[]) =>
    names.map((name, i) => ({ src: base + name, caption: captions[i] }));
  const prompt = (index: number, text: string) => <Prompt locale={locale} title={c.prompts[index]} text={text} />;
  function action(path: string, label: string, primary = false) {
    const app = path.startsWith('/app');
    const href = app
      ? path + (path.includes('?') ? '&' : '?') + 'lang=' + locale
      : path.startsWith('/video/') || path.startsWith('#')
        ? path
        : local(path);
    const Icon = path.startsWith('#')
      ? ArrowDown
      : path.startsWith('/video/')
        ? CirclePlay
        : primary
          ? UserRoundPlus
          : ArrowUpRight;
    return (
      <a
        className={primary ? s.primary : s.action}
        href={href}
        data-analytics-event={app ? 'tool_cta_click' : undefined}
        data-analytics-cta-location={app ? 'blog_character_guide' : undefined}
        data-analytics-tool-name={
          app ? (path.startsWith(builder) ? 'character_builder' : path.split('?')[0].slice(5) || 'video') : undefined
        }
        data-analytics-tool-surface={app ? 'public' : undefined}
      >
        {primary && <Icon aria-hidden size={18} />}
        {label}
        {!primary && <Icon aria-hidden size={16} />}
      </a>
    );
  }

  return (
    <article className={s.guide} data-character-guide={locale}>
      <header className={s.heroLayout}>
        <div>
          <div className={s.eyebrow}>
            <ScanFace size={18} aria-hidden />
            Character Studio
          </div>
          <h1>
            {end === undefined ? (
              post.title
            ) : (
              <>
                {start}
                <em>{c.accent}</em>
                {end}
              </>
            )}
          </h1>
          <p>{post.lead}</p>
          <div className={s.actions}>
            {action(builder, c.create, true)}
            {action('#models', c.choose)}
          </div>
        </div>
        <Pictures
          kind="hero"
          locale={locale}
          pictures={pictures(
            ['sol.jpg', 'backlot.webp', 'air.webp'],
            [c.hero[0] + ' · Sol', 'HappyWan · ' + c.hero[1], 'Seedance 2.6 · ' + c.hero[2]],
          )}
        />
      </header>
      <div className={s.byline}>{byline}</div>
      <nav className={s.nav} aria-label={post.title}>
        {sections.map((key, i) => (
          <a key={key} href={'#' + key}>
            {c.nav[i]}
          </a>
        ))}
      </nav>
      <p className={s.intro}>{c.intro}</p>

      <section id="portrait">
        <Heading index={0}>{c.portrait}</Heading>
        <div className={s.grid}>
          <div>
            <ol className={s.list}>
              {c.steps.map((step, i) => (
                <li key={step}>
                  <span>{i + 1}</span>
                  <Text>{step}</Text>
                </li>
              ))}
            </ol>
            <aside className={s.tip}>
              <Lightbulb size={20} aria-hidden />
              {c.saved}
            </aside>
            <div className={s.actions}>{action('/academy/create-character', c.academy)}</div>
          </div>
          <div>
            <Pictures
              locale={locale}
              kind="screens"
              pictures={c.screens.map((caption, i) => ({
                src: '/academy-media/' + (23 + i) + '/step-2.webp',
                caption,
              }))}
            />
            {c.screenNote && <p className={s.caption}>{c.screenNote}</p>}
          </div>
        </div>
        {prompt(0, c.portraitPrompt)}
      </section>

      <section id="looks">
        <Heading index={1}>{c.looks}</Heading>
        <div className={s.wide}>
          <div>
            <Pictures
              kind="wardrobe"
              locale={locale}
              pictures={walk.steps.map((p) => ({ src: p.image, caption: p.title, alt: p.alt }))}
            />
            <p className={s.caption}>
              {walk.title} · {walk.description}
            </p>
          </div>
          <div>
            <h3>{c.outfit}</h3>
            {c.clothes.map((t) => (
              <Text key={t}>{t}</Text>
            ))}
            <div className={s.actions}>{action('/app/library?section=characters', c.library)}</div>
          </div>
        </div>
        <div className={s.grid}>
          <div>
            <h3>{c.sheet}</h3>
            {c.views.map((t) => (
              <Text key={t}>{t}</Text>
            ))}
            <div className={s.actions}>
              {action('/blog/ai-character-sheet-generator', c.sheetLink)}
              {action('/app/image', c.image)}
            </div>
          </div>
          <Pictures
            kind="single"
            locale={locale}
            pictures={[
              {
                src: '/assets/blog/character-builder/consistent-character-eight-panel-sheet.webp',
                caption: c.sheetCaption,
              },
            ]}
          />
        </div>
        {prompt(1, c.posePrompt)}
      </section>

      <section id="switch" className={s.cinema}>
        <Heading index={2}>{c.transfer}</Heading>
        <Listen>
          <div>
            <h3>{c.casting}</h3>
            <Text>{c.source}</Text>
            <figure className={s.audio}>
              <figcaption>{c.voice}</figcaption>
              <audio controls preload="none" src={base + 'voice.m4a'} aria-label={c.voice} />
            </figure>
          </div>
          <Deck locale={locale} names={['Seedance 2.6', 'HappyWan']}>
            <div>
              <Film locale={locale} name="bank" title="Seedance 2.6 · 21 s" />
              {action('/video/seedance-2-6-bank-heist-dialogue', c.watch)}
            </div>
            <div>
              <Film locale={locale} name="walk" title="HappyWan · 6 s" />
              {action('/app?engine=happywan&mode=ref2v', c.tryPortrait)}
            </div>
          </Deck>
        </Listen>
        <aside className={s.quote}>
          <Quote size={22} aria-hidden />
          <div>
            <b lang="en">Who are you talking to?</b>
            <p>{c.dialogue}</p>
          </div>
        </aside>
        <h3>{c.refs}</h3>
        <Pictures
          kind="story"
          locale={locale}
          pictures={pictures(
            ['bank1.webp', 'bank2.webp', 'bank3.webp'],
            c.actions.map((a, i) => i + 2 + ' · ' + a),
          )}
        />
        <Steps items={c.directing} />
        {prompt(2, c.bankPrompt)}
        <p className={s.checks}>{c.checks}</p>
      </section>

      <section id="models">
        <Heading index={3}>{c.pick}</Heading>
        <div className={s.even}>
          {c.recommendations.map((t) => (
            <Text key={t}>{t}</Text>
          ))}
        </div>
        <Models
          locale={locale}
          modelPath={local('/models')}
          copy={{ filters: c.filters, columns: c.columns, uses: c.uses, modes: c.modes, try: c.try }}
        />
        <div className={s.foot}>
          <p className={s.caption}>{c.note}</p>
          {action('/models', c.all)}
        </div>
        <div className={s.wide}>
          <Film locale={locale} name="partners" title="Every Floor · 20 s" />
          <div>
            <h3>{c.duo}</h3>
            <Text>{c.partners}</Text>
            <p>{c.cuts}</p>
            <div className={s.actions}>
              {action('/video/seedance-2-6-every-floor', c.watch)}
              {action('/academy/reference-image', c.attach)}
            </div>
          </div>
        </div>
        <Pictures
          kind="inputs"
          locale={locale}
          pictures={pictures(['taxi.webp', '02-2-nova.jpg', '02-3-metropole.jpg', '02-4-coupe.jpg'], c.roles)}
        />
        <p className={s.caption}>{c.duoNote}</p>
      </section>

      <section id="reuse">
        <Heading index={4}>{c.keep}</Heading>
        <div className={s.grid}>
          <div>
            <Text>{c.snow}</Text>
            <div className={s.actions}>{action('/video/seedance-2-6-plane-to-beach-tracking-shot', c.watch)}</div>
          </div>
          <Frames locale={locale} tips={c.tips} />
        </div>
        <Steps items={c.reuse} />
        <div className={s.actions}>
          {action('/academy/use-character', c.academy)}
          {action('/app/studio', 'Studio · Milo')}
        </div>
        {prompt(3, c.nextPrompt)}
      </section>

      <section id="films">
        <Heading index={5}>{c.again}</Heading>
        <div className={s.grid}>
          <div>
            <Text>{c.close}</Text>
            <Pictures kind="single" locale={locale} pictures={pictures(['close.webp'], [c.shared])} />
          </div>
          <Deck locale={locale} names={['One Match', 'Dad', 'The Small']}>
            {['match', 'dad', 'apartment'].map((name, i) => (
              <div key={name}>
                <Film
                  locale={locale}
                  name={name}
                  title={['One Match. Five Worlds.', 'How My Dad Got to School', 'The Small'][i]}
                />
                <p>{c.films[i]}</p>
              </div>
            ))}
          </Deck>
        </div>
      </section>

      <section id="repair">
        <Heading index={6}>{c.repair}</Heading>
        <div className={s.checks}>
          <Text>{c.edit}</Text>
        </div>
        <div className={s.wide}>
          <div>
            <Comparison locale={locale} name="popcorn" />
            <p className={s.caption}>The Small · HappyWan</p>
          </div>
          <div>
            <h3>{c.tub}</h3>
            {c.popcorn.map((t) => (
              <p key={t}>{t}</p>
            ))}
            <div className={s.actions}>
              {action('/app?engine=happywan&mode=v2v', c.modify)}
              {action('/academy/modify-video', c.academy)}
            </div>
          </div>
        </div>
        {prompt(4, c.tubPrompt)}
        <details className={s.extra}>
          <summary>{c.stunt}</summary>
          <div className={s.wide}>
            <div>
              <Comparison locale={locale} name="gorilla" />
              <p className={s.caption}>Wrong Species · HappyWan · 16 s</p>
            </div>
            <div>
              <Text>{c.gorilla}</Text>
              <div className={s.actions}>
                {action('/app?engine=happywan&mode=extend', 'HappyWan · ' + c.extendMode)}
                {action('/academy/extend-video', c.extend)}
              </div>
            </div>
          </div>
          <div className={s.ending}>
            <Film locale={locale} name="party" title="Wrong Species · +7 s" />
          </div>
        </details>
        <div className={s.recast} id="character-studio-in-motion">
          <h3>{c.recast}</h3>
          <p>{c.why}</p>
          <div className={s.even}>
            {c.methods.map((method, i) => (
              <div key={method}>
                <b>
                  {method}
                  <span>{i ? '2–30 s' : '2–45 s'}</span>
                </b>
                <small>{i ? 'Wan 3 Prime' : 'HappyWan'}</small>
                <p>{c.timing[i]}</p>
              </div>
            ))}
          </div>
          <div className={s.actions}>
            {action(builder + '?mode=recast', c.recastLink)}
            {action('/tools/recast', c.methodLink)}
          </div>
        </div>
      </section>

      <section id="trouble">
        <Heading index={7}>{c.troubleshoot}</Heading>
        <div className={s.grid}>
          <div>
            <Pictures kind="single" locale={locale} pictures={pictures(['train.webp'], ['Express · Seedance 2.6'])} />
            <p>{c.train}</p>
          </div>
          <div className={s.faq} dangerouslySetInnerHTML={{ __html: content }} />
        </div>
        <div className={s.finish}>
          <div>
            <h3>{c.end}</h3>
            <p>{c.challenge}</p>
          </div>
          <a
            href={builder + '?lang=' + locale}
            className={s.primary}
            data-analytics-event="tool_cta_click"
            data-analytics-cta-location="blog_character_guide_end"
            data-analytics-tool-name="character_builder"
            data-analytics-tool-surface="public"
          >
            {c.create}
            <ArrowRight size={18} aria-hidden />
          </a>
        </div>
      </section>
    </article>
  );
}
