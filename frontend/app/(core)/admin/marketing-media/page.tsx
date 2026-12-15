import { requireAdmin } from '@/server/admin';
import { marketingMediaEnabled } from '@/server/marketing-media/store';
import { MarketingMediaLibrary } from './_components/MarketingMediaLibrary.client';
import './library.css';

export const dynamic='force-dynamic';

export const metadata = { title: 'Médiathèque' };

export default async function MarketingMediaPage({searchParams}:{searchParams:Promise<{videoId?:string}>}) {
  await requireAdmin();
  const {videoId}=await searchParams;
  if (!marketingMediaEnabled()) return <>
    <h1>Médiathèque</h1>
    <p role="status" className="ar-empty">La bibliothèque de copies du site n’est pas activée sur cet environnement.</p>
  </>;
  return <MarketingMediaLibrary key={videoId} initialVideoId={typeof videoId==='string'?videoId:''}/>;
}
