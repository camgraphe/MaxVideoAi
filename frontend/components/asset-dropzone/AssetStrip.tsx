import type { ReactNode } from 'react';
import { AssetFieldTooltip } from './AssetFieldTooltip';

export function assetGridClass(collection: boolean, count: number) {
  if (collection) return count > 1 ? 'grid-cols-2' : 'grid-cols-1';
  if (count >= 4) return 'grid-cols-2 lg:grid-cols-4';
  if (count === 3) return 'grid-cols-1 sm:grid-cols-2 xl:grid-cols-3';
  return count <= 1 ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2';
}

type AssetStripProps = {
  title?: string;
  className?: string;
  tooltipId: string;
  details: string[];
  children: ReactNode;
};

export function AssetStrip({ title, className, tooltipId, details, children }: AssetStripProps) {
  return (
    <div role="group" aria-label={title} className={className}>
      <div className="mb-2 flex items-center gap-2 text-sm font-semibold tracking-tight">
        {title}
        <AssetFieldTooltip tooltipId={tooltipId} details={details} fullBleedSingleAsset={false} />
      </div>
      <div className="grid grid-cols-4 gap-2 [&>div]:h-16 [&>div]:min-w-0 [&>div]:rounded-lg [&>div]:bg-bg dark:[&>div]:bg-white/[0.04]">
        {children}
      </div>
    </div>
  );
}
