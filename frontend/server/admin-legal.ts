import { listLegalDocuments } from '@/lib/legal';
import type { DocumentRecord } from '@/lib/admin/legal-document';
import { query } from '@/lib/db';

export async function readLegalRegistry() {
  const documents = await listLegalDocuments();
  const mode = (process.env.LEGAL_RECONSENT_MODE ?? 'soft').toLowerCase();
  const graceDays = Number.parseInt(process.env.LEGAL_RECONSENT_GRACE_DAYS ?? '14', 10);
  return {
    documents: documents.map(doc => ({...doc, publishedAt:doc.publishedAt?.toISOString() ?? null})),
    reconsent: { mode: mode === 'hard' ? 'hard' : 'soft', graceDays: Number.isNaN(graceDays) ? 0 : Math.max(0, graceDays) },
  };
}

type Edit = {
  key: DocumentRecord['key']; version: string; title?: string; url?: string; publishedAt: Date;
  previous?: Omit<DocumentRecord,'key'>;
};

export async function updateLegalRecord({key,version,title,url,publishedAt,previous}: Edit) {
  // The reader exposes timestamps with millisecond precision. Keep sub-millisecond
  // precision intact on a title-only edit so the original publication time survives.
  const [row] = await query<Omit<DocumentRecord,'publishedAt'> & {published_at:Date}>(`
    UPDATE legal_documents
       SET version = $2, title = COALESCE($3,title), url = COALESCE($4,url),
           published_at = CASE WHEN date_trunc('milliseconds', published_at) = $5::timestamptz THEN published_at ELSE $5 END
     WHERE key = $1 AND ($6::boolean OR (
       version = $7 AND title = $8 AND url = $9
       AND date_trunc('milliseconds', published_at) IS NOT DISTINCT FROM $10::timestamptz))
     RETURNING key, version, title, url, published_at`,
    [key,version,title ?? null,url ?? null,publishedAt,!previous,previous?.version ?? null,
      previous?.title ?? null,previous?.url ?? null,previous?.publishedAt ?? null]);
  return row ? {key:row.key,title:row.title,url:row.url,version:row.version,publishedAt:row.published_at.toISOString()} : null;
}
