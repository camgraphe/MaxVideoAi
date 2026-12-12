import Image from 'next/image';
import { getToolArtwork } from '@/src/components/tools/toolbox-art';
import type { AppNavItem } from './app-navigation';
import { AppGlyph } from './AppGlyph';

export function AppMenuIcon({ item }: { item: AppNavItem }) {
  const artwork = item.href.startsWith('/app/tools/') && getToolArtwork(item.id);
  if (!artwork) return <AppGlyph name={item.glyph} />;
  return (
    <Image
      className="app-tool-mark"
      src={artwork}
      alt=""
      width={32}
      height={32}
      sizes="32px"
      loading="lazy"
    />
  );
}
