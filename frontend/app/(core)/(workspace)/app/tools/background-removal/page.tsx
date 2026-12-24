import BackgroundRemovalWorkspace from '@/components/tools/BackgroundRemovalWorkspace';
import { BACKGROUND_REMOVAL_STUDIO_COLORS } from '@/lib/tools-background-removal';

type Props = { searchParams: Promise<{ background?: string | string[] }> };

export default async function BackgroundRemovalToolPage({ searchParams }: Props) {
  const { background } = await searchParams;
  return <BackgroundRemovalWorkspace background={BACKGROUND_REMOVAL_STUDIO_COLORS.find(color => color === background)} />;
}
