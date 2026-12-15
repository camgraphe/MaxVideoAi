import { listEditorialDrafts } from '@/server/editorial/repository';
import { requireAdmin } from '@/server/admin';
import { EditorialInventory } from './_components/EditorialInventory';
import './editorial.css';

export const metadata = { title: 'Site et articles' };
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function EditorialDraftListPage() {
  await requireAdmin();
  const drafts = await listEditorialDrafts();
  return <EditorialInventory drafts={drafts.map(({articleId,version,createdAt,titles,publicationStatus,approvedAt,publishedVersion,correctionCount})=>({
    articleId,version,createdAt,titles,publicationStatus,approvedAt,publishedVersion,correctionCount,
  }))}/>;
}
