import { EngineIcon } from '@/components/ui/EngineIcon';
import type { EngineCatalogEntry } from '../_lib/compare-page-types';

export function CompareSideHeading({ name, entry }: { name: string; entry?: EngineCatalogEntry }) {
  return (
    <div className="compare-side-heading">
      {entry && <EngineIcon engine={{ id: entry.engineId, brandId: entry.brandId, label: name }} size={28} framed={false} />}
      {name}
    </div>
  );
}
