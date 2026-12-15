import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireAdmin } from '@/server/admin';
import { listSeoWatchVideoRows } from '@/server/video-seo';
import { ReportSummary } from '@/components/admin/reports/ReportSummary';
import { VideoSeoCandidateForm } from './_components/VideoSeoCandidateForm.client';
import { VideoSeoInventoryTable } from './_components/VideoSeoInventoryTable';
import { buildVideoSeoSummary, buildWatchRows, splitVideoSeoRows } from './_lib/video-seo-admin-helpers';
import { inventoryItem, projectReview } from './_lib/inventory';
import './video-seo.css';

export const metadata = { title: 'SEO vidéo' };
export const dynamic = 'force-dynamic';

export default async function AdminVideoSeoPage({searchParams}:{searchParams:Promise<{video?:string}>}) {
  try { await requireAdmin(); } catch { notFound(); }
  const {video} = await searchParams;
  const rows = buildWatchRows(await listSeoWatchVideoRows());
  const selected = rows.find(row=>row.entry.id===video);
  const { candidateRows, indexedRows, disabledRows } = splitVideoSeoRows(rows);
  const { engineFamilies, strongRows } = buildVideoSeoSummary(rows);
  const blockers = candidateRows.filter(row=>row.technicalEligibilityBlockers.length || row.editorialQaErrors.length);
  return <div className="ar-report vs-home">
    <header className="ad-heading">
      <div><h1>SEO vidéo</h1><p>{rows.length} fiches · {engineFamilies} familles · {strongRows} fiches complètes et différenciées</p></div>
      <div className="ar-title-actions">
        <a className="ad-button" href="/sitemap-video.xml" target="_blank" rel="noopener noreferrer">Sitemap vidéo ↗</a>
        <VideoSeoCandidateForm key={video ?? ''} initialVideoId={selected || typeof video!=='string' ? undefined : video.slice(0,200)}
          existing={rows.map(row=>row.entry.id)}/>
      </div>
    </header>
    <ReportSummary items={[
      {label:'Éligibles au sitemap vidéo',value:indexedRows.length,tone:'green',note:'Sélection validée'},
      {label:'Candidatures',value:candidateRows.length,tone:'blue',note:'Hors sitemap'},
      {label:'Avec blocages',value:blockers.length,tone:'amber',note:'Parmi les candidatures'},
      {label:'Désactivées',value:disabledRows.length,note:'Archives'},
    ]}/>
    <VideoSeoInventoryTable rows={rows.map(inventoryItem)} selectedRow={selected ? projectReview(selected) : null}/>
    <footer className="ar-line">
      <p className="ar-note">L’éligibilité au sitemap ne confirme pas l’indexation par Google.</p>
      <div className="ar-tools">
        <Link prefetch={false} href="/admin/moderation">Modération</Link>
        <Link prefetch={false} href="/admin/playlists">Pages exemples</Link>
        <Link prefetch={false} href="/admin/seo">Search Console</Link>
      </div>
    </footer>
  </div>;
}
