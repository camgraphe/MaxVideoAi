'use client';
import Image from 'next/image';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useId, useState } from 'react';
import { CREATOR_TOOLBOX, TOOLBOX, type ToolMediaKind } from '@/lib/toolbox/catalogue';
import { isQuickToolArtId, QUICK_TOOL_ART, WORKSHOP_ART } from './toolbox-art';
import { toolboxCopy, type ToolboxVisualId } from './toolbox-copy';
import styles from './tools-catalogue.module.css';
import { getReleasedCreatorToolIds, isCreatorToolPublic } from '@/lib/toolbox/creator-availability';
const CreatorCatalogueSection = dynamic(() => import('./CreatorCatalogueSection.client'));

/** Capability projection shared with embedded tool choosers. */
export function ToolboxCatalogue({ locale, mediaKind, onSelect }: { locale: string; mediaKind?: ToolMediaKind; onSelect?: (id: string, kind?: ToolMediaKind) => void }) {
  const [filter, setFilter] = useState<ToolMediaKind | 'all'>(mediaKind ?? 'all');
  const copy = toolboxCopy(locale);
  const id = useId();
  const quickTools = [...TOOLBOX.filter(tool => tool.group === 'quick'),
    ...CREATOR_TOOLBOX.filter(tool => tool.id === 'video-focus-fix' && isCreatorToolPublic(tool.id))];
  const quick = quickTools.flatMap(tool => {
    // Focus Fix has one card and opens the mode matching the current media filter.
    const kinds: readonly ToolMediaKind[] = tool.id === 'video-focus-fix' ? [filter === 'image' ? 'image' : 'video'] : tool.inputKinds;
    return kinds.filter(kind => filter === 'all' || kind === filter).map(kind => ({
      ...tool, mediaKind: kind, visual: (tool.id === 'upscale' ? `upscale-${kind}` : tool.id) as ToolboxVisualId,
      href: tool.id === 'upscale' || (tool.id === 'video-focus-fix' && kind === 'image') ? `${tool.href}?kind=${kind}` : tool.href,
    }));
  });
  const workshops = TOOLBOX.filter(tool => tool.group === 'workshop' && (filter === 'all' || tool.inputKinds.includes(filter)));
  const visibleCount = quick.length;
  return <div className={styles.catalogue}>
    <header className={styles.heading}>
      <h1>{copy.workspace}</h1>
      <div className={styles.filters} role="group" aria-label={copy.filtersLabel}>
        {(['all', 'image', 'video', 'audio'] as const).map(kind => (
          <button type="button" key={kind} aria-pressed={filter === kind} onClick={() => setFilter(kind)}>{copy[kind]}</button>
        ))}
      </div>
    </header>
    {workshops.length > 0 ? <section className={styles.workshopSection} aria-labelledby={`${id}-workshops`}>
      <div className={styles.sectionBar}><h2 id={`${id}-workshops`}>{copy.workshops}</h2></div>
      <ul className={styles.workshopGrid}>{workshops.map(tool => {
        const text = copy.tools[tool.id as ToolboxVisualId];
        return <li key={tool.id}><Link prefetch={false} href={tool.href} className={styles.workshop}>
          <div className={styles.workshopArt}>
            <Image src={WORKSHOP_ART[tool.id as keyof typeof WORKSHOP_ART]} alt="" fill sizes="(max-width: 700px) 90vw, 30vw" loading="lazy" />
          </div>
          <div className={styles.workshopCaption}><span className={styles.kind}>{text.tag}</span><h3>{text.title}</h3><p>{text.body}</p></div>
        </Link></li>;
      })}</ul>
    </section> : null}
    {quick.length ? <section>
      <div className={styles.sectionBar}>
        <h2>{copy.quick}</h2>
        <p aria-live="polite">{visibleCount} {visibleCount === 1 ? copy.resultCountSingular : copy.results}</p>
      </div>
      <ul className={styles.quickGrid}>{quick.map(tool => {
        const text = copy.tools[tool.visual];
        const artwork = isQuickToolArtId(tool.visual) ? QUICK_TOOL_ART[tool.visual] : null;
        const content = <>
          <div className={styles.quickArt}>{artwork ? <Image src={artwork} alt="" fill sizes="(max-width: 700px) 46vw, (max-width: 1050px) 44vw, 22vw" loading="lazy" /> : null}</div>
          <div className={styles.quickCaption}>
            <span className={styles.kind}>{text.tag}</span>
            <h3>{text.title}</h3>
            <p>{text.body}</p>
          </div>
        </>;
        return <li key={tool.visual}>{onSelect ? <button type="button" className={styles.quickTool} onClick={() => onSelect(tool.id, tool.mediaKind)}>{content}</button> : <Link prefetch={false} className={styles.quickTool} href={tool.href} aria-label={`${text.title} — ${copy.open}`}>{content}</Link>}</li>;
  })}</ul>
    </section> : null}
    {getReleasedCreatorToolIds().length > 0 ? <CreatorCatalogueSection locale={locale} filter={filter} onSelect={onSelect} /> : null}
    {filter === 'audio' && <div className={styles.audioLink}>
      <p>{copy.audioHint}</p><Link href="/app/audio" prefetch={false}>{copy.audioOpen}</Link>
    </div>}
  </div>;
}
