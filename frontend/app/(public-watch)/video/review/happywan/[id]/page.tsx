import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { canReadHappyWanGalleryReview, findHappyWanReviewClip } from '@/server/happywan-gallery-review';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'HappyWan Preview',
  robots: { index: false, follow: false },
};

export default async function HappyWanReviewVideoPage({ params }: { params: Promise<{ id: string }> }) {
  if (!await canReadHappyWanGalleryReview()) notFound();
  const { id } = await params;
  const clip = await findHappyWanReviewClip(id);
  if (!clip) notFound();
  const { video } = clip;
  return (
    <main className="mx-auto w-full max-w-5xl px-5 py-10 sm:px-8">
      <h1 className="text-3xl font-semibold">{video.promptExcerpt}</h1>
      <p className="mb-6 mt-2 text-sm text-text-secondary">{video.engineLabel} · {video.durationSec} s</p>
      <video src={video.videoUrl} poster={video.thumbUrl} controls playsInline preload="none"
        className="mx-auto max-h-[75vh] w-full rounded-card bg-black object-contain"
        style={{ aspectRatio: `${video.outputWidth} / ${video.outputHeight}` }} />
    </main>
  );
}
