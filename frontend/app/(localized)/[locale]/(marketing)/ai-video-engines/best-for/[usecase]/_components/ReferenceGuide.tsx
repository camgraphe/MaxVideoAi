import { ArrowDown, ArrowUpRight, ChevronRight } from 'lucide-react';
import { EngineIcon } from '@/components/ui/EngineIcon';
import { Link } from '@/i18n/navigation';
import type { AppLocale } from '@/i18n/locales';
import type { ExamplePreviewPick, RankedPick } from '../_lib/best-for-detail-config';
import { guide as C, referenceLimits } from '../_lib/reference-guide';
import { selectionReviewDay } from '../_lib/best-for-selection-review';
import { BestForSceneCard } from './BestForSceneCard.client';
import { ReferenceInputs } from './ReferenceInputs.client';
import './reference-guide.css';

function Model({ pick, size }: { pick: RankedPick; size: number }) {
  const name = pick.engine?.marketingName ?? pick.slug;
  return <Link href={{ pathname: '/models/[slug]', params: { slug: pick.slug } }} className="rg-model" aria-label={name} prefetch={false}>
    <EngineIcon engine={{ id: pick.slug, label: name, brandId: pick.engine?.brandId }} size={size} rounded="xl"
      imageOptions={{ loading: 'eager', unoptimized: true }} />
    {name}<ArrowUpRight size={15} strokeWidth={1.7} aria-hidden />
  </Link>;
}

export function ReferenceOpening({ locale: l, eyebrow, description, films, title }: {
  locale: AppLocale; eyebrow: string; description: string; films: ExamplePreviewPick[]; title: string;
}) {
  const day = selectionReviewDay('reference-to-video');
  return <div className="rg-opening">
    <header className="bf-hero">
      <div className="rg-meta">
        <nav id="breadcrumb" className="bf-breadcrumb" aria-label={C.breadcrumb[l]}><Link href="/ai-video-engines/best-for">{eyebrow}</Link><ChevronRight size={13} aria-hidden /><span>{C.crumb[l]}</span></nav>
        <span>{C.revised[l]} <time dateTime={day}>{new Intl.DateTimeFormat(l, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(day))}</time></span>
      </div>
      <div className="rg-intro">
        <h1>{title}</h1>
        <div>
          <p>{description}</p>
          <div className="rg-jumps">
            <a href="#compare-shortlist">{C.compare[l]}<ArrowDown size={16} aria-hidden /></a>
            {l === 'en'
              ? <a className="ref-jump" href="#keep-the-edit">See before &amp; after<ArrowDown size={16} aria-hidden /></a>
              : <a className="ref-jump" href="#try-a-prompt">{C.tryPrompt[l]}<ArrowDown size={16} aria-hidden /></a>}
          </div>
        </div>
      </div>
    </header>
    {films.length > 0 && <section id="examples" aria-labelledby="rg-examples">
      <h2 className="sr-only" id="rg-examples">{C.gallery[l]}</h2>
      <div className="bf-scene-grid">{films.map((film, i) => {
        const scene = film.example;
        if (!scene) return null;
        const name = film.engine?.marketingName ?? film.slug;
        const assets = film.referenceAssets ?? [];
        const imageCount = assets.filter(asset => asset.kind === 'image').length;
        const hasAudio = assets.some(asset => asset.kind === 'audio');
        return <article className="bf-scene" key={scene.id}>
          <div className="rg-film-head">
            <h3><Model pick={film} size={29} /></h3>
            <a href={scene.watchPath} className="rg-prompt" aria-label={C.prompt[l] + ' · ' + scene.title}>{C.prompt[l]}<ArrowUpRight size={14} aria-hidden /></a>
          </div>
          <BestForSceneCard slug={film.slug} name={name} scene={scene} locale={l} priority={!i} wide={films.length === 1} coverOnly />
          {assets.length > 0 && <div className="rg-under">
            <ReferenceInputs assets={assets} name={name} locale={l} />
            <span>{imageCount} {(imageCount === 1 ? C.single : C.many)[l]}{hasAudio && ' + ' + C.voice[l]}</span>
          </div>}
          <p>{scene.watchFor}</p>
        </article>;
      })}</div>
    </section>}
  </div>;
}

export function ReferenceTable({ picks, locale: l }: { picks: RankedPick[]; locale: AppLocale }) {
  return <section className="rg-table" id="compare-shortlist" aria-labelledby="rg-compare">
    <h2 id="rg-compare">{C.selection[l]}</h2>
    <p>{C.inputs[l]}</p>
    <table aria-labelledby="rg-compare" role="table">
      <thead><tr>{[C.model, C.images, C.clips, C.recordings, C.why].map(item => <th key={item.en} scope="col">{item[l]}</th>)}</tr></thead>
      <tbody>{picks.map(pick => {
        const limits = referenceLimits[pick.slug];
        return <tr key={pick.slug} className="rg-row">
          <th scope="row"><Model pick={pick} size={30} /></th>
          {(['image', 'video', 'audio'] as const).map((key, i) => {
            const count = limits?.[key];
            return <td key={key} className="rg-count">
              <small aria-hidden="true">{[C.images, C.clips, C.recordings][i][l]}</small>
              {count === 0 ? <span className="rg-no-upload">{C.noAudio[l]}</span> : <span>{count ?? '—'}</span>}
              {key !== 'image' && Boolean(count) && <em>{limits.seconds} s {C.perType[l]}</em>}
            </td>;
          })}
          <td className="rg-reason">{pick.reason}</td>
        </tr>;
      })}</tbody>
    </table>
    <details className="bf-method" id="selection-method"><summary>{C.method[l]}</summary>
      <p>{C.detail[l]}</p><p>{C.timing[l]}</p>
    </details>
  </section>;
}
