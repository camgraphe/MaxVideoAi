import type { LegalDocumentKey } from '@/lib/legal';

export type DocumentRecord = {
  key: LegalDocumentKey; version:string; title:string; url:string; publishedAt:string | null;
};

export function safeDocumentUrl(value: string) {
  if (!value.trim() || /[\\\s]/.test(value)) return false;
  if (value.startsWith('/') && !value.startsWith('//')) return true;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password;
  } catch { return false; }
}
