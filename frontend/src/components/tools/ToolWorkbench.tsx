'use client';
import type { ReactNode, ChangeEventHandler } from 'react';
import Link from 'next/link';
import { HeaderBar } from '@/components/HeaderBar';
import { AppSidebar } from '@/components/AppSidebar';
import { buildLoginHref } from '@/lib/auth-entry-href';
import { ArrowUpRight, Images, Upload } from 'lucide-react';
import { isQuickToolArtId, type QuickToolArtId } from './toolbox-art';
import { finishingGuidance, relatedFinishes } from './finishing-guidance';
import { toolDirectory, toolLanguage } from './tool-directory';
import { ToolboxScene } from './ToolboxScene';
import { toolboxCopy, type ToolboxVisualId } from './toolbox-copy';
import styles from './tool-workbench.module.css';

/** Presentation slots keep existing service/quote/media controllers reusable in Studio. */
export function ToolWorkbench({ locale, visual, title, source, settings, preview, recent, children, embedded = false }: { locale: string; visual?: ToolboxVisualId; title?: string; source: ReactNode; settings?: ReactNode; preview: ReactNode; recent?: ReactNode; children?: ReactNode; embedded?: boolean }) {
  const copy = toolboxCopy(locale);
  const body = <div className={styles.workbench}>
    <header className={styles.header}><Link href={`/app/tools?lang=${toolLanguage(locale)}`} prefetch={false}>← {copy.back}</Link><div><h1>{title ?? (visual ? copy.tools[visual].title : copy.title)}</h1>
      {visual && <p>{copy.tools[visual].body}</p>}</div></header>
    {children}
    <div className={styles.layout}><section aria-label={copy.settings} className={styles.rail}>{source}{settings}</section><section className={styles.stage}>{preview}</section></div>
    {recent ? <section className={styles.recent}>{recent}</section> : null}
  </div>;
  if (embedded) return body;
  return <div className="flex min-h-screen flex-col bg-bg"><HeaderBar /><div className="flex min-w-0 flex-1 flex-col md:flex-row"><AppSidebar /><main className="app-scroll-surface min-w-0 flex-1 overflow-y-auto">{body}</main></div></div>;
}
export function ToolEmptyPreview({ locale, visual, children, photo = false }: { locale: string; visual: ToolboxVisualId; photo?: boolean; children?: ReactNode }) {
  const copy = toolboxCopy(locale);
  return (
    <div className={styles.emptyPreview}>
      <div className={styles.scene}>
        {children ?? <ToolboxScene kind={visual} />}
        {visual !== 'background-removal' && <span>{copy.illustration}</span>}
      </div>
      {isQuickToolArtId(visual) && <ToolPreviewGuide locale={locale} visual={visual} photo={photo} />}
    </div>
  );
}

export function ToolPreviewGuide({ locale, visual, photo = false }: { locale: string; visual: QuickToolArtId; photo?: boolean }) {
  const hints = finishingGuidance(locale);
  const related = photo ? ['upscale-image'] as const : relatedFinishes[visual];
  const options = toolDirectory(locale, visual === 'upscale-image' || photo ? 'image' : 'all');
  return <section className={styles.guide}>
    <p>{photo && visual === 'background-removal'
      ? (locale === 'fr' ? 'Essayez un fond clair et un fond sombre pour vérifier les contours et les cheveux.'
        : locale === 'es' ? 'Prueba un fondo claro y otro oscuro para revisar los bordes y el pelo.'
        : 'Try a light and a dark background to check edges and fine hair.')
      : hints.guide[visual][1]}</p>
    <nav aria-label={hints.compare}>
      {related.map(id => {
        const tool = options.find(item => item.key === id) ?? (id === 'upscale-video' ? toolDirectory(locale, 'video').find(item => item.key === id) : undefined);
        if (!tool) return null;
        return <Link key={id} href={tool.href} prefetch={false} title={tool.title}>{hints.guide[id][0]}<ArrowUpRight aria-hidden="true" size={14} /></Link>;
      })}
    </nav>
  </section>;
}
export function ToolSourceInput({ locale, kind, onKindChange, url, name, disabled, uploading, onUpload, onLibrary, onUrlChange, allowUrl = true, accept, compact = false }: { locale: string; kind: 'image' | 'video'; onKindChange?: (kind: 'image' | 'video') => void; url: string; name?: string | null; disabled?: boolean; uploading?: boolean; onUpload: ChangeEventHandler<HTMLInputElement>; onLibrary: () => void; onUrlChange: (url: string) => void; allowUrl?: boolean; accept?: string; compact?: boolean }) {
  const copy = toolboxCopy(locale);
  const media = locale === 'fr' ? 'Médias' : locale === 'es' ? 'Medios' : 'Media';
  return <section data-tool-source className={styles.source}><div className={styles.sourceHeading}><h2 className="sr-only">{copy.source}</h2>{onKindChange ? <div className={styles.segments}>{(['image', 'video'] as const).map(value => <button key={value} type="button" aria-pressed={kind === value} onClick={() => onKindChange(value)} disabled={disabled || uploading}>{copy[value]}</button>)}</div> : <span>{copy[kind]}</span>}</div>
    <div className={styles.sourceActions}><label className={styles.upload} aria-disabled={disabled || uploading}><input aria-label={copy.import} type="file" accept={accept ?? `${kind}/*`} disabled={disabled || uploading} onChange={onUpload} />{compact ? <Upload size={17} aria-hidden /> : <span aria-hidden="true">↥</span>}<strong>{uploading ? '…' : copy.import}</strong></label>
    <button type="button" className={styles.library} onClick={onLibrary} disabled={disabled || uploading}>
      {compact ? <>
        <Images size={17} aria-hidden />
        <strong aria-hidden className="text-[13px] font-[550]">{media}</strong>
        <span className="sr-only">{copy.library}</span>
      </> : <><span aria-hidden="true">▦</span>{copy.library}</>}
    </button></div>
    {name ? <p className={styles.sourceName} title={name}>{name}</p> : null}
    {allowUrl ? <details className={styles.url}><summary>{copy.url}</summary><label><span className="sr-only">{copy.url}</span><input type="url" value={url} onChange={event => onUrlChange(event.target.value)} disabled={disabled || uploading} placeholder="https://…" /></label></details> : null}
  </section>;
}
export function ToolProcessing({ locale }: { locale: string }) { const copy = toolboxCopy(locale); return <div role="status" className={styles.processing}><span aria-hidden="true">◌</span><div><strong>{copy.processing}</strong></div></div>; }

export function ToolAuthNotice({ locale, path, kind, onKindChange }: {
  locale: string; path: string; kind?: 'image' | 'video'; onKindChange?: (kind: 'image' | 'video') => void;
}) {
  const copy = toolboxCopy(locale);
  return <div data-tool-sign-in className={styles.entry}>
    {onKindChange && <div className={styles.segments}>
      {(['image', 'video'] as const).map(value =>
        <button key={value} type="button" aria-pressed={kind === value} onClick={() => onKindChange(value)}>{copy[value]}</button>)}
    </div>}
    <Link className={styles.signIn} prefetch={false} href={buildLoginHref({ mode: 'signin', nextPath: path, locale: toolLanguage(locale) })}>
      <Upload size={16} aria-hidden="true" />{finishingGuidance(locale).import}
    </Link>
  </div>;
}
