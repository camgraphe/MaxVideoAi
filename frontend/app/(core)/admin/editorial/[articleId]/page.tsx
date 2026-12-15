import { cache } from 'react';
import Link from 'next/link';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getEditorialVersion, getLatestEditorialVersion, listEditorialVersions } from '@/server/editorial/repository';
import { getEditorialPublication } from '@/server/editorial/publication-queue';
import { listEditorialCorrections } from '@/server/editorial/corrections';
import { getEditorialChecks, getEditorialQaIssue } from '@/server/editorial/checks';
import { validateEditorialCheckReport } from '@/lib/editorial/checks';
import { requireAdmin } from '@/server/admin';
import { getEditorialStatusLabel } from '../_lib/editorial-status';
import { EditorialArticle } from '../_components/EditorialArticle';
import { EditorialTrendResearch } from '../_components/EditorialTrendResearch';
import { PublicationTools } from '../_components/PublicationTools';
import { VersionPicker } from '../_components/VersionPicker.client';
import '../editorial.css';
import '../_components/editorial-article.css';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
type Props = { params: Promise<{ articleId: string }>; searchParams: Promise<{ version?: string; locale?: string }> };

const readVersion = cache(async (articleId:string, requested?:string) => {
  if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(articleId)) notFound();
  if (requested != null && (!/^[1-9]\d{0,9}$/.test(requested) || Number(requested)>2147483647)) notFound();
  const version = requested ? await getEditorialVersion(articleId, Number(requested)) : await getLatestEditorialVersion(articleId);
  if (!version) notFound();
  return version;
});

async function preview({params,searchParams}:Props) {
  await requireAdmin();
  const [{articleId},query] = await Promise.all([params, searchParams]);
  const locale:'fr'|'es'|'en' = query.locale==='fr' || query.locale==='es' ? query.locale : 'en';
  return { articleId, locale, version:await readVersion(articleId,query.version) };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const {version,locale} = await preview(props);
  const variant = version.draft.locales[locale];
  return { title:variant.title, description:variant.description, keywords:variant.keywords, robots:{index:false,follow:false} };
}

export default async function EditorialDraftPreviewPage(props: Props) {
  const {articleId,locale,version} = await preview(props);
  const n = version.version;
  const [checks,versions,corrections,publication,qaIssue] = await Promise.all([
    getEditorialChecks(articleId,n), listEditorialVersions(articleId), listEditorialCorrections(articleId,n),
    getEditorialPublication(articleId,n), getEditorialQaIssue(articleId,n),
  ]);
  let checked = false;
  let warnings: Array<{url:string;status:number}> = [];
  if (checks) {
    try {
      const report = validateEditorialCheckReport(version.draft,version.digest,checks.report);
      warnings = report.links.filter(link=>[401,403,429].includes(link.status));
      checked = true;
    } catch { /* Stale checks must be run again for the selected version. */ }
  }
  return <div className="ed-review ar-report">
    <header>
      <div className="ed-meta">
        <Link prefetch={false} href="/admin/editorial">← Articles</Link>
        <VersionPicker versions={versions} articleId={articleId} current={n} locale={locale}/>
        <span>{new Date(version.createdAt).toLocaleString('fr-FR',{timeZone:'Europe/Madrid'})}</span>
        <strong>{corrections.length?'Correction demandée':getEditorialStatusLabel(publication?.status ?? null,version.approvedAt)}</strong>
      </div>
      <nav aria-label="Langue de l’article" className="ad-switch">{(['fr','en','es'] as const).map(language=>
        <Link key={language} prefetch={false} href={`/admin/editorial/${articleId}?version=${n}&locale=${language}`}
          aria-current={language===locale?'page':undefined}>{language.toUpperCase()}</Link>)}</nav>
    </header>
    <div className="ed-panels">
      <PublicationTools key={n+'-'+locale} version={version} locale={locale} latest={versions[0]} corrections={corrections}
        publication={publication} qaIssue={qaIssue} checked={checked} warnings={warnings}>
        <EditorialTrendResearch research={version.draft.research}/>
      </PublicationTools>
    </div>
    <EditorialArticle draft={version.draft} locale={locale} articleId={articleId} version={n}/>
  </div>;
}
