import { CopyPromptButton } from '@/components/CopyPromptButton';
import { getMcpInternalLink } from '@/lib/mcp-internal-links';
import type { ContentEntry } from '@/lib/content/markdown';
import '@/components/marketing/public-prose.css';
import { Check, ChevronRight } from 'lucide-react';
import type { AppLocale } from '@/i18n/locales';
import type {
  BestForDetailCopy,
  BestForEntry,
  RankedPick,
} from '../_lib/best-for-detail-config';
import {
  buildReasonSentence,
  buildUsecaseMistakes,
} from '../_lib/best-for-detail-helpers';

export function EditorialReasonCard({
  entry,
  picks,
  locale,
  copy,
}: {
  entry: BestForEntry;
  picks: RankedPick[];
  locale: AppLocale;
  copy: BestForDetailCopy;
}) {
  return (
    <section className="rounded-[14px] border border-hairline bg-surface p-5 shadow-sm">
      <h2 className="text-xl font-semibold text-text-primary">{copy.whyTitle}</h2>
      <div className="mt-4 space-y-3 text-sm leading-relaxed text-text-secondary">
        {picks.slice(0, 4).map((pick) => (
          <p key={pick.slug}>
            <strong className="font-semibold text-text-primary">{pick.engine?.marketingName ?? pick.slug}</strong>{' '}
            {buildReasonSentence(locale, entry.slug, pick)}
          </p>
        ))}
      </div>
      <a href="#full-analysis" className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-brand hover:text-brandHover">
        {copy.fullAnalysis}
        <ChevronRight className="h-4 w-4" aria-hidden />
      </a>
    </section>
  );
}

export function MistakesCard({
  locale,
  usecaseSlug,
  criteria,
  copy,
}: {
  locale: AppLocale;
  usecaseSlug: string;
  criteria: string[];
  copy: BestForDetailCopy;
}) {
  const mistakes = buildUsecaseMistakes(locale, usecaseSlug, criteria);
  return (
    <section className="rounded-[14px] border border-hairline bg-surface p-5 shadow-sm">
      <h2 className="text-xl font-semibold text-text-primary">{copy.mistakesTitle}</h2>
      <ul className="mt-4 space-y-3">
        {mistakes.map((mistake) => (
          <li key={mistake} className="flex items-start gap-3 text-sm leading-relaxed text-text-secondary">
            <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-text-primary/5 text-text-primary">
              <Check className="h-3.5 w-3.5" aria-hidden />
            </span>
            <span>{mistake}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function BestForContent({ content, contentComing, locale, mcpPublication }: {
  content: ContentEntry | null;
  contentComing: string;
  locale: AppLocale;
  mcpPublication?: Parameters<typeof getMcpInternalLink>[2];
}) {
  if (!content) {
    return (
      <div className="rounded-card border border-hairline bg-surface p-6 text-sm text-text-secondary shadow-card">
        {contentComing}
      </div>
    );
  }

  const sections = content.content.split(/(?=<h2[ >])/).filter(Boolean);
  const rows = sections.flatMap(section => {
    const heading = section.match(/^<h2[^>]*>([\s\S]*?)<\/h2>/);
    if (!heading) return [{ heading: '', body: section }];
    const body = section.slice(heading[0].length);
    // Questions stay individually visible and accessible, with server-rendered answers.
    if (/<h3[ >]/.test(body)) return body.split(/(?=<h3[ >])/).flatMap(part => {
      const question = part.match(/^<h3[^>]*>([\s\S]*?)<\/h3>/);
      return question ? [{ heading: question[1], body: part.slice(question[0].length) }] : [];
    });
    return [{ heading: heading[1], body }];
  });
  return <div id="full-analysis">
    {content.mcpCreation && getMcpInternalLink(locale, 'examples', mcpPublication) ? (
      <section data-mcp-ad-story className="public-prose prose mb-8">
        <h2>{content.mcpCreation.title}</h2>
        <p>{content.mcpCreation.body}</p>
        <a href={content.mcpCreation.href}>{content.mcpCreation.label} →</a>
      </section>
    ) : null}
    {rows.map((row, index) => {
      if (!row.heading) return <div key={index} className="public-prose prose" dangerouslySetInnerHTML={{ __html: row.body }} />;
      // Each guide's test shot is the only blockquote. Keep the preparation and
      // review instructions outside the text sent to the clipboard.
      const id = 'guide-prompt-' + index;
      const isShot = row.body.includes('<blockquote>');
      const isReferenceExercise = isShot && content.slug === 'reference-to-video';
      const prose = isReferenceExercise
        ? row.body.replace(/<blockquote>\s*<p>([\s\S]*?)<\/p>\s*<\/blockquote>/, '<blockquote><p>$1</p></blockquote>')
        : row.body;
      const body = isShot ? prose.replace('<blockquote>', '<blockquote id="' + id + '">') : prose;
      return (
        <details key={index} className={isShot ? 'bf-shot' : undefined}
          open={isReferenceExercise || undefined}>
          <summary><h3 dangerouslySetInnerHTML={{ __html: row.heading }} /></summary>
          <div className="public-prose prose" dangerouslySetInnerHTML={{ __html: body }} />
          {isShot && <CopyPromptButton
            promptElementId={id}
            copyLabel={{ en: 'Copy prompt', fr: 'Copier le prompt', es: 'Copiar el prompt' }[locale]}
            copiedLabel={{ en: 'Copied', fr: 'Copié', es: 'Copiado' }[locale]}
          />}
        </details>
      );
    })}
  </div>;
}
