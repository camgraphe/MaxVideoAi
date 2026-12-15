import Image from 'next/image';
import { buildGalleryOpening } from '@/components/examples/examples-discovery-layout';
import { isHappyWanGalleryReviewId } from '@/lib/happywan-gallery-review-paths';
import type { CurationPreview } from '@/lib/admin/playlist-curation';

/** The public discovery grid may promote the first portrait ahead of earlier landscape entries. */
export function galleryPreviewOrder(preview: CurationPreview) {
  const page = preview.effective?.firstPageIds ?? preview.items.slice(0, 24).map(item => item.id);
  const items = new Map(preview.items.map(item => [item.id, item]));
  const discovery = Boolean(preview.effective?.catalogLayout);
  const complete = page.every(id => items.has(id) && !isHappyWanGalleryReviewId(id));
  const { opening, rest } = buildGalleryOpening(
    page.map(id => items.get(id) ?? { id }), discovery && complete,
  );
  return { items, opening, rest, complete, discovery };
}

export function PlacementFirstPage({ preview }: { preview: CurationPreview }) {
  const { items, opening, rest, complete, discovery } = galleryPreviewOrder(preview);
  const pinned = Boolean(preview.effective?.openingFormats.length);
  function card(id: string, index: number, cover: boolean) {
    const item = items.get(id);
    return <li key={id} className="min-w-0" data-preview-id={id} title={item?.prompt || id}>
      <div className={cover ? 'absolute inset-0' : 'relative mb-1 aspect-video overflow-hidden rounded-md bg-surface-2'}>
        {item?.thumbUrl ? <Image fill src={item.thumbUrl} alt="" unoptimized
          className={cover ? 'object-cover' : 'object-contain'} sizes={cover ? '380px' : '160px'} /> : null}
        <span className="absolute left-1 top-1 rounded bg-black/70 px-1 text-white">{index + 1}.</span>
      </div>
      {' '}<span className={cover ? 'sr-only' : 'block truncate'}>{item?.prompt || id}</span>
    </li>;
  }
  return <>
    {opening.length ? <>
      <h4 className="mb-1 mt-4 text-sm font-semibold">À la une · {pinned ? 'sélection fixe' : 'sélection automatique'}</h4>
      {!pinned && <p className="mb-2 text-xs text-text-secondary">
        La page met en avant les trois premières vidéos 16:9 et le premier portrait 9:16 compatibles.
      </p>}
      <ol aria-label="À la une" className="placement-opening text-xs">
        {opening.map(({ id }, index) => card(id, index, true))}
      </ol>
    </> : discovery && !complete ? <p className="mt-3 text-xs text-text-secondary">
      Certaines vignettes manquent. Seul l’ordre de la sélection est disponible.
    </p> : null}
    {rest.length ? <>
      <h4 className="mb-2 mt-4 text-sm font-semibold">
        {preview.effective?.catalogLayout === false ? 'Ordre de la sélection' : 'Première page'} · jusqu’à 24 vidéos
      </h4>
      <ol className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4" start={opening.length + 1}>
        {rest.map(({ id }, index) => card(id, index + opening.length, false))}
      </ol>
    </> : null}
  </>;
}
