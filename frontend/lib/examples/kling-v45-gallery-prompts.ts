import type { AppLocale } from '@/i18n/locales';
import type { ExampleGalleryVideo } from '@/components/examples/examples-gallery-types';
import { getPublicWatchIdentity } from '@/lib/public-watch-identities';
import reviewedFilms from '@/config/kling-v4-5-preview-reviewed-films.json';

type ReviewedClip = { id: string; mode: string; resolution: string; inputs: readonly unknown[] };
type Proofs = Readonly<Record<string, ReviewedClip | undefined>>;
export type PromptCard = Pick<ExampleGalleryVideo, 'href' | 'sourcePromptExcerpt'> &
  Partial<Pick<ExampleGalleryVideo, 'id' | 'engineIconId'>>;

const studies = [
  { slot: 'birthday', frames: 0, en: 'text to video', fr: 'texte vers vidéo', es: 'de texto a video' },
  { slot: 'photo-finish', frames: 1, en: 'animate a still image', fr: 'animer une image', es: 'animar una imagen' },
  { slot: 'tango', frames: 2, en: 'first and last frames', fr: 'images de début et de fin', es: 'fotogramas inicial y final' },
] as const;

/** A public 480p result documents the output. It grants no right to finish the original take. */
export function klingPreviewPromptLinks(
  locale: AppLocale,
  cards: readonly PromptCard[],
  records: Proofs = reviewedFilms,
  identityFor: (id: string) => { id: string; slug: string; title: string } | undefined = getPublicWatchIdentity,
) {
  const label = { en: 'Kling 4.5 Preview prompt', fr: 'Prompt Kling 4.5 Preview', es: 'Prompt de Kling 4.5 Preview' }[locale];
  return studies.flatMap(study => {
    const film = records[study.slot];
    if (!film || film.mode !== (study.frames ? 'i2v' : 't2v') || film.inputs.length !== study.frames) return [];
    const watch = identityFor(film.id);
    if (!watch || watch.id !== film.id) return [];
    const href = '/video/' + watch.slug;
    if (!cards.some(card => card.id === film.id && card.engineIconId === 'kling-v4-5-preview' &&
      card.href === href && card.sourcePromptExcerpt?.trim())) return [];
    return [{ href, label: `${label} · ${watch.title} · ${study[locale]} · ${film.resolution}` }];
  });
}
