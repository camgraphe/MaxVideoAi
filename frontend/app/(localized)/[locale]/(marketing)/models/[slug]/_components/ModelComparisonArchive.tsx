import type { AppLocale } from '@/i18n/locales';
import { Link } from '@/i18n/navigation';
import { getModelComparisonArchive } from '../_lib/model-comparison-archive';

const labels = {
  en: {
    title: 'Archived comparisons',
    body: (name: string) => `Revisiting an older project? Compare the settings and limits of ${name} with those of another model. Some versions are no longer available.`,
  },
  fr: {
    title: 'Comparatifs archivés',
    body: (name: string) => `Vous reprenez un ancien projet ? Comparez ${name} à un autre modèle pour vérifier les formats et les réglages pris en charge. Certaines versions ne sont plus disponibles.`,
  },
  es: {
    title: 'Comparativas archivadas',
    body: (name: string) => `¿Retomas un proyecto antiguo? Compara los ajustes y límites de ${name} con los de otro modelo. Algunas versiones ya no están disponibles.`,
  },
};

export function ModelComparisonArchive({ slug, locale }: { slug: string; locale: AppLocale }) {
  const archive = getModelComparisonArchive(slug, locale);
  if (!archive) return null;
  const copy = labels[locale];
  return (
    <div className="mx-auto max-w-6xl px-6 pb-12">
      <details className="border-y border-hairline" data-archived-comparisons="">
        <summary className="cursor-pointer py-5 text-lg font-semibold">
          {copy.title} <span className="ml-1 text-sm font-normal text-text-secondary">({archive.links.length})</span>
        </summary>
        <p className="max-w-3xl pt-3 text-sm leading-6 text-text-secondary">{copy.body(archive.name)}</p>
        <ul className="grid gap-x-6 gap-y-1 py-5 sm:grid-cols-2 lg:grid-cols-3">
          {archive.links.map(item => (
            <li key={item.slug}>
              <Link
                prefetch={false}
                href={{ pathname: '/ai-video-engines/[slug]', params: { slug: item.slug } }}
                className="inline-block py-2 text-sm font-medium underline underline-offset-4"
              >
                <span className="sr-only">{archive.name} vs </span>{item.opponent}
              </Link>
            </li>
          ))}
        </ul>
      </details>
    </div>
  );
}
