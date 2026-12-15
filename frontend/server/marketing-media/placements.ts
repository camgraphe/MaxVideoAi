import { VIDEO_SEO_EDITORIAL_ENTRIES } from '@/config/video-seo-editorial';
import { query, type QueryExecutor } from '@/lib/db';
import type { MarketingPlacement } from '@/lib/marketing-media';
import sources from '@/config/public-video-sources.json';
import type { MarketingRow } from './store';

const TABLES = ['playlists', 'playlist_items', 'homepage_sections', 'playlist_curations', 'video_seo_pages'];
export async function marketingPlacementTables(db: QueryExecutor): Promise<Set<string>> {
  const found = await db.query<{ name: string }>(
    `SELECT name FROM unnest($1::text[]) AS name WHERE to_regclass('public.'||name) IS NOT NULL`,
    [TABLES],
  );
  return new Set(found.map((row) => row.name));
}

/** Inventory all saved placements, including temporarily hidden selections.
 * Never-ready files do not own the original's existing public placements.
 * The same projection guards deletion of a single copy and populates an entire page.
 */
export async function marketingPlacementsForRows(rows:MarketingRow[],db:QueryExecutor={query},tables?:Set<string>) {
  const result=new Map<string,MarketingPlacement[]>();
  const owned=rows.filter(row=>row.state==='ready'||row.tombstone);
  if (!owned.length) return result;
  const ids=owned.map(row=>row.video_id);
  const available=tables??await marketingPlacementTables(db);
  type Gallery={video_id:string;id:string;name:string|null;slug:string|null};
  const [playlists,curations,sections,pages]=await Promise.all([
    available.has('playlist_items')&&available.has('playlists')?db.query<Gallery>(`
      SELECT DISTINCT pi.video_id,p.id::text AS id,p.name,p.slug FROM playlists p
      JOIN playlist_items pi ON pi.playlist_id=p.id WHERE pi.video_id=ANY($1::text[])`,[ids]):[],
    available.has('playlist_curations')?db.query<Gallery>(`
      SELECT v.video_id,c.playlist_id::text AS id,${available.has('playlists')?'p.name,p.slug':'NULL AS name,NULL AS slug'}
      FROM playlist_curations c
      ${available.has('playlists')?'LEFT JOIN playlists p ON c.playlist_id=p.id':''}
      CROSS JOIN unnest($1::text[]) AS v(video_id)
      WHERE to_jsonb(c)->'ordered_ids' @> jsonb_build_array(v.video_id)
        OR to_jsonb(c)->'opening_ids' @> jsonb_build_array(v.video_id)`,[ids]):[],
    available.has('homepage_sections')?db.query<{video_id:string;key:string}>(
      'SELECT video_id,key FROM homepage_sections WHERE video_id=ANY($1::text[])',[ids]):[],
    available.has('video_seo_pages')?db.query<{video_id:string;seo_status:string}>(
      'SELECT video_id,seo_status FROM video_seo_pages WHERE video_id=ANY($1::text[])',[ids]):[],
  ]);
  const statuses=new Map(VIDEO_SEO_EDITORIAL_ENTRIES.map(entry=>[entry.id,entry.seoStatus as string]));
  for (const page of pages) statuses.set(page.video_id,page.seo_status);
  const galleries=[...playlists,...curations];
  for (const row of owned) {
    const id=row.video_id;
    const placements:MarketingPlacement[]=[];
    const encoded=encodeURIComponent(id);
    if (row.publication.visibility==='public') placements.push({kind:'public',label:'Vidéo publique',href:'/video/'+encoded});
    const seen=new Set<string>();
    for (const place of galleries) {
      if (place.video_id!==id||seen.has(place.id)) continue;
      seen.add(place.id);
      placements.push({kind:'playlist',label:place.name||place.slug||'Sélection enregistrée',
        href:'/admin/playlists?'+new URLSearchParams({playlistId:place.id,videoId:id})});
    }
    for (const section of sections) if (section.video_id===id) placements.push({
      kind:'homepage',label:'Accueil · '+section.key,href:'/admin/home?slot='+encodeURIComponent(section.key),
    });
    const status=statuses.get(id);
    if (status&&status!=='disabled') placements.push({kind:'watch',label:'Fiche vidéo',href:'/admin/video-seo?videoId='+encoded});
    const originals=new Set(row.files.flatMap(file=>[file.sourceUrl,file.url]));
    const original=row.source_record?.job?.video_url;
    if (typeof original==='string') originals.add(original);
    for(const source of sources.sources) if(originals.has(source.url))
      placements.push({kind:'authored',label:'Démo intégrée · '+source.assetId+' (source conservée)'});
    result.set(id,placements);
  }
  return result;
}

export async function listMarketingPlacements(
  row: MarketingRow,
  db: QueryExecutor = { query },
  tables?: Set<string>,
): Promise<MarketingPlacement[]> {
  return (await marketingPlacementsForRows([row],db,tables)).get(row.video_id)??[];
}
