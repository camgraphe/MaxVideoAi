import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { readHappyWanReviewWatch } from '@/server/happywan-gallery-review-watch';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'HappyWan Preview',
  robots: { index: false, follow: false },
};

export default async function HappyWanReviewVideoRedirect({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const review = await readHappyWanReviewWatch(id);
  if (!review) notFound();
  redirect(review.watchHref);
}
