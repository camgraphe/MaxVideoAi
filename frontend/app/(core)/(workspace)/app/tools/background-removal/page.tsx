import BackgroundRemovalWorkspace from '@/components/tools/BackgroundRemovalWorkspace';
import { BACKGROUND_REMOVAL_STUDIO_COLORS } from '@/lib/tools-background-removal';

type Props = { searchParams: Promise<{ background?: string | string[]; kind?: string | string[] }> };

export default async function BackgroundRemovalToolPage({ searchParams }: Props) {
  const { background, kind } = await searchParams;
  return <BackgroundRemovalWorkspace kind={kind === 'image' ? 'image' : 'video'}
    background={BACKGROUND_REMOVAL_STUDIO_COLORS.find(color => color === background)} />;
}
