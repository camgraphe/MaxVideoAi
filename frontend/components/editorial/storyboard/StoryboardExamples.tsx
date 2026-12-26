import React from 'react';
import Link from 'next/link';
import type { PublicEditorialArticle } from '@/lib/editorial/public-article';
import type { EditorialBlock } from '@/lib/editorial/schema';
import { StoryboardPlayer } from './StoryboardPlayer.client';
import { CutComparison } from './CutComparison.client';
import { PlannerWithInputs, StoryboardFields } from './StoryboardPrompt.client';
import { ShotInspector } from './ShotInspector.client';
import edit from './edit-copy.json';
import files from './sources.json';
import labels from './labels.json';

export type Board = {
  url: string; png: string; alt: string; caption: string; heading: string; width: number; height: number;
};

type Render = (block: EditorialBlock) => React.ReactNode;

/** Only attach films to their original grids. Future edits can fall back to the standard reader. */
export function storyboardLayout(article: PublicEditorialArticle, byline?: React.ReactNode) {
  if (article.canonicalSlug !== 'storyboard-to-video-ai') return;
  const { locale, blocks, title } = article.article;
  const c = labels[locale];
  const boards: Board[] = [];
  const find = (id: string) => blocks.find(b => b.id === id);
  const approved = [
    ['board-one', 'pit-stop-board', files.sheet0],
    ['board-a', 'happywan-storyboard-01', files.sheet1],
    ['board-b', 'happywan-storyboard-02', files.sheet2],
  ] as const;
  for (const [id, assetId, png] of approved) {
    const block = find(id);
    const asset = article.assets.find(a => a.id === assetId);
    if (!asset || block?.type !== 'media' || block.assetId !== asset.id || block.presentation !== 'single') return;
    if (files.boards[assetId] !== asset.sha256) return;
    boards.push({ url: asset.url, png, alt: block.alt ?? '', caption: block.caption, heading: block.heading || '',
      width: asset.width, height: asset.height });
  }
  const intro = find('first-watch');
  const end = find('try');
  if (intro?.type !== 'text' || intro.paragraphs.length !== 1 || !intro.paragraphs[0]?.text || end?.type !== 'conclusion' || !end.cta) return;
  const chapters = ['project', 'starter', 'continuation', 'second-brief', 'clock', 'board-times', 'bridge', 'models', 'maker'];
  const trim = find('trim');
  if (trim?.type !== 'text' || trim.paragraphs.some(p => !p.text) || trim.paragraphs.length !== 3) return;
  const expected = {
    project: 'text', starter: 'prompt', continuation: 'text', 'second-brief': 'prompt',
    clock: 'text', 'board-times': 'comparison', bridge: 'prompt', models: 'text', maker: 'text',
    render: 'steps', recovery: 'text',
  };
  if (blocks.length !== 17 || Object.entries(expected).some(([id, type]) => find(id)?.type !== type)) return;
  const extra = edit[locale];
  const cta = end.cta;
  return function renderStoryboard(render: Render) {
    return <>
      <header className="sb-heading" id="first-watch">
        <div>{intro.heading} <span>/</span> {c.marker}</div>
        <h1>{title}</h1>
        <p>{intro.paragraphs[0].text}</p>
      </header>
      <StoryboardFields>
        <StoryboardPlayer locale={locale} boards={boards} blocks={blocks.filter(b => chapters.includes(b.id))} />
        <div className="sb-service">
          {render(find('models')!)}
          <aside>
            {render(find('maker')!)}
            <div className="sb-actions">
              <a className="sb-btn" href={cta.href} target="_blank" rel="noopener noreferrer">{cta.label} ↗</a>
              <small>{c.launchSetup}</small>
            </div>
            <details id="try">
              <summary>{c.more}</summary>
              {end.paragraphs.map(p => <p key={p}>{p}</p>)}
            </details>
          </aside>
        </div>
        <section className="sb-extras">
          <h2>{extra.heading}</h2>
          <CutComparison locale={locale} title={trim.heading} paragraphs={trim.paragraphs.map(p => p.text!)} />
          <details className="sb-fold" id="settings">
            <summary>{extra.settings}</summary>
            <div className="sb-tail">
              <div>{render(find('render')!)}</div>
              <div>
                <h3>{extra.original}</h3>
                <p>{extra.instructions}</p>
                <div className="sb-actions">
                  <a className="sb-btn sb-pale" href={files.kit6}>6 · {c.zip1} ↓</a>
                  <a className="sb-btn sb-pale" href={files.kit12}>12 · {c.zip} ↓</a>
                  <Link href={`/app?engine=happywan&mode=ref2v&lang=${locale}`} prefetch={false} target="_blank" rel="noopener noreferrer">{extra.open} ↗</Link>
                </div>
                {render(find('recovery')!)}
              </div>
            </div>
          </details>
          <PlannerWithInputs locale={locale} href={cta.href} />
          <ShotInspector index={1} locale={locale} boards={boards} />
          <ShotInspector index={0} locale={locale} boards={boards} />
        </section>
      </StoryboardFields>
      <footer className="sb-byline">{byline}</footer>
    </>;
  };
}
