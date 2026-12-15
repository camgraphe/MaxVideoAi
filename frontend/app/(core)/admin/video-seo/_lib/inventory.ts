import type { WatchRow } from './video-seo-admin-helpers';

export function inventoryItem(row:WatchRow) {
  return {
    h1:row.editorial?.h1 ?? row.generatedTitle,
    id:row.entry.id, title:row.editorial?.seoTitle || row.generatedTitle, engine:row.video?.engineLabel ?? row.entry.engineLabel,
    thumb:row.video?.thumbUrl ?? null, keyword:row.targetKeyword, path:row.watchPath,
    status:row.seoStatus, sitemap:row.inVideoSitemap, editorial:row.editorialQaErrors.length,
    technical:row.technicalEligibilityBlockers.length, completeness:row.completenessScore,
    differentiation:row.differentiationScore,
  };
}

// Never send prompt snapshots, raw settings or account identifiers with an inventory of links.
export function projectReview({video,editorial,entry,...row}:WatchRow) {
  return {
    ...row,
    entry: {id:entry.id,engineFamily:entry.engineFamily,engineLabel:entry.engineLabel,
      publishedAt:entry.publishedAt, sourceLabel:entry.sourceLabel,sourcePath:entry.sourcePath},
    editorial:editorial ? {...editorial,updatedBy:null} : null,
    video:video ? {
      videoUrl:video.videoUrl, thumbUrl:video.thumbUrl, hasAudio:video.hasAudio,
      visibility:video.visibility,indexable:video.indexable,aspectRatio:video.aspectRatio,
      createdAt:video.createdAt,durationSec:video.durationSec,engineLabel:video.engineLabel,
    } : null,
  };
}
export type SeoReview = ReturnType<typeof projectReview>;
export type SeoItem = ReturnType<typeof inventoryItem>;

export const statuses:Record<string,string> = {
  draft:'Brouillon',approved:'Approuvée',candidate:'Candidate',needs_edits:'À modifier',disabled:'Désactivée',
};
export function searchInventory(rows:SeoItem[],scope:string,query:string) {
  const fold=(value:string)=>value.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
  const terms = fold(query).split(/\s+/).filter(Boolean);
  return rows.filter(item=>{
    if (scope==='eligible' && !item.sitemap) return false;
    if (scope==='archives' && item.status!=='disabled') return false;
    if (scope==='candidates' && (item.sitemap || item.status==='disabled')) return false;
    if (scope==='issues' && (item.sitemap || item.status==='disabled' || !(item.editorial || item.technical))) return false;
    const search = fold([item.title,item.engine,item.id,item.keyword,item.path,statuses[item.status]].join(' '));
    return terms.every(term=>search.includes(term));
  });
}
