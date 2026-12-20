import Image from 'next/image';
import { ArrowUpRight } from 'lucide-react';
import type { AppLocale } from '@/i18n/locales';
import { getCreationStoriesCopy } from './creation-stories-copy';
import { McpCutPlayer } from './McpCutPlayer.client';

const sources = [
  { model: 'Wan 3', slug: 'wan-3-passing-lane', references: 7 },
  { model: 'Kling 4.0', slug: 'kling-4-0-above-the-bowl', references: 2 },
  { model: 'MAGI-2', slug: 'magi-2-ink-escape', references: 6 },
];

export function McpCreationStories({ locale, inGuide = false }: { locale: AppLocale; inGuide?: boolean }) {
  const copy = getCreationStoriesCopy(locale);
  const prefix = locale === 'en' ? '' : `/${locale}`;
  const guide = inGuide ? '#setup' : `${prefix}/${locale === 'es' ? 'integraciones' : 'integrations'}/codex`;
  return (
    <section id="creative-examples" className="mcp-section mcp-creations" aria-labelledby="mcp-edit-heading">
      <div className="container-page mcp-edit">
        <div className="mcp-edit-intro">
          <h2 id="mcp-edit-heading">{copy.title} <em>{copy.end}</em></h2>
          <p>{copy.body}</p>
        </div>
        <McpCutPlayer locale={locale} copy={copy} guide={guide} inGuide={inGuide} />
        <div className="mcp-edit-sources">
          <h3>{copy.foot}</h3>
          <div className="mcp-edit-clips">
            {sources.map(({ model, slug, references }, i) => (
              <a key={slug} href={`/video/${slug}`} aria-label={`${copy.shot} · ${model} · ${copy.refNames[i]}`}>
                <Image src={`/media/mcp/creations/red-source-${i + 1}.webp`} width={276} height={156}
                  alt={copy.refNames[i]} loading="lazy" unoptimized />
                <span><strong>{model}</strong><small>{references} {copy.refs}</small></span>
                <ArrowUpRight size={16} aria-hidden="true" />
              </a>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

export function McpCreationHostBridge({ locale }: { locale: AppLocale }) {
  const copy = getCreationStoriesCopy(locale);
  const prefix = locale === 'en' ? '' : `/${locale}`;
  return (
    <div data-creation-host-scope className="mcp-section">
      <div className="container-page">
        <p>{copy.bridge}</p>
        <a className="mcp-text-link" href={`${prefix}/mcp#creative-examples`}>{copy.bridgeLink} →</a>
      </div>
    </div>
  );
}
