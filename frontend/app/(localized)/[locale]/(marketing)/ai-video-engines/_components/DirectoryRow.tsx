import { ArrowUpRight, Layers2 } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { getPartnerBrandMark } from '@/lib/brand-partners';
import { EngineIcon } from '@/components/ui/EngineIcon';

type Brand = { name: string; id?: string };
export type DirectoryBrands = Record<string, Brand>;

export function DirectoryRow({ entry, brands }: {
  entry: { slug: string; label: string };
  brands?: DirectoryBrands;
}) {
  const slugs = brands ? entry.slug.split('-vs-') : [];
  const [left, right] = slugs.map(slug => brands?.[slug]);
  const marks = left && right ? [left, right]
    .map((model, index) => ({ id: slugs[index], brandId: model.id, label: model.name }))
    .filter((model, index, models) => {
      const mark = getPartnerBrandMark(model);
      return mark && (!index || mark !== getPartnerBrandMark(models[0]));
    }) : [];
  return (
    <Link
      href={{ pathname: '/ai-video-engines/[slug]', params: { slug: entry.slug } }}
      prefetch={false} aria-label={entry.label} className="hub-match">
      {left && right ? (
        <>
          <div className="hub-marks" aria-hidden>
            {marks.length ? marks.map(model => (
              <EngineIcon key={model.id} size={34} rounded="full" engine={model} />
            )) : <Layers2 size={24} strokeWidth={1.6} />}
          </div>
          <span>{left.name} <em>vs</em> {right.name}</span>
        </>
      ) : <span>{entry.label}</span>}
      {brands && <ArrowUpRight aria-hidden size={17} />}
    </Link>
  );
}
