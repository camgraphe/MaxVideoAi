import { query } from '@/lib/db';
import { marketingPlacementsForRows } from './placements';
import { marketingItem, type MarketingRow } from './store';

export async function listMarketingMedia(offset=0,search='',status='') {
  const safeOffset = Number.isSafeInteger(offset)&&offset>=0 ? Math.min(offset,2147483647) : 0;
  const params:Array<number|string>=[safeOffset];
  const conditions=["state<>'deleted'"];
  if (status==='public') conditions.push("state='ready' AND publication->>'visibility'='public'");
  if (status==='private') conditions.push("state='ready' AND COALESCE(publication->>'visibility','private')<>'public'");
  if (status==='pending') conditions.push("state IN ('copying','failed','deleting')");
  if (search.trim()) {
    params.push(search.trim().slice(0,200));
    conditions.push(`strpos(lower(concat_ws(' ',video_id,
      COALESCE(publication->>'engine_label',source_record#>>'{job,engine_label}'),
      COALESCE(publication->>'prompt',source_record#>>'{job,prompt}'))),lower($2))>0`);
  }
  const rows=await query<MarketingRow>(`
    SELECT * FROM marketing_media WHERE ${conditions.join(' AND ')}
    ORDER BY created_at DESC,video_id DESC LIMIT 21 OFFSET $1`,params);
  const page=rows.slice(0,20);
  const placements=await marketingPlacementsForRows(page);
  return {
    items:page.map(row=>({...marketingItem(row),placements:placements.get(row.video_id)??[]})),
    nextOffset:rows.length>20?safeOffset+20:null,
  };
}
