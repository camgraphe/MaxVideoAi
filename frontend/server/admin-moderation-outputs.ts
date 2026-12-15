import { parseStoredImageRenders } from '@/lib/image-renders';
import { isPlaceholderMediaUrl } from '@/lib/media';
import type { ModerationSurface } from '@/lib/admin/moderation-filters';
import { previewKind, type ReviewMedia } from '@/lib/admin/moderation-media';
import { applyOutputsToJobPayload, listJobOutputsByJobIds } from '@/server/media-library/job-outputs';
import type { JobOutputRecord } from '@/server/media-library-records';
import { resolveModerationMediaReadUrl } from './admin-moderation-media';

type Row = {
  job_id: string; user_id: string | null; editorial_copy?: boolean;
  video_url: string | null; audio_url: string | null; thumb_url: string | null; render_ids: unknown;
};

export async function moderationLibraryOutputs(rows:Row[]) {
  // A published marketing video uses its independent editorial copy. Never replace it with a private job output.
  const ids = rows.filter(row=>!row.editorial_copy).map(row=>row.job_id);
  if (!ids.length) return new Map<string, JobOutputRecord[]>();
  return listJobOutputsByJobIds(ids, { ensureSchema: false });
}

export async function projectReviewMedia(row: Row, surface: ModerationSurface, records?: JobOutputRecord[]) {
  // Retain explicit deletions. A missing historical projection may use the job's stored media.
  const owned = row.editorial_copy ? undefined : records?.filter(entry =>
    entry.jobId === row.job_id && entry.userId === row.user_id);
  // A pending output cannot be used as a fallback through a legacy column.
  // This projection is read-only. Only rows with no library history may fall back.
  const readable = owned?.map(entry => entry.status === 'ready' ? entry : { ...entry, status: 'deleted' });
  const primary = row.video_url ? previewKind(row.video_url, surface === 'image' ? 'image' :
    surface === 'audio' && !row.audio_url ? 'audio' : 'video') : 'video';
  const shadowed = primary !== 'video' && owned?.some(entry =>
    entry.kind === primary && entry.metadata.role !== 'last_frame');
  const current = applyOutputsToJobPayload({
    jobId: row.job_id, videoUrl: shadowed ? null : row.video_url, audioUrl: row.audio_url, thumbUrl: row.thumb_url,
    imageRenders: parseStoredImageRenders(row.render_ids).entries,
  }, readable);
  const grants = new Map<string, Promise<string | undefined>>();
  const read = (url?: string | null) => {
    if (!url || isPlaceholderMediaUrl(url)) return;
    let grant = grants.get(url);
    if (!grant) {
      grant = resolveModerationMediaReadUrl(url, row.user_id);
      grants.set(url, grant);
    }
    return grant;
  };
  const [videoUrl, audioUrl, thumbUrl] = await Promise.all([
    read(current.videoUrl), read(current.audioUrl), read(current.thumbUrl),
  ]);
  const ready = (kind:'audio'|'video') => (owned ?? [])
    .filter(output => output.kind===kind && output.status==='ready')
    .sort((a,b)=>a.position-b.position);
  const variants = async (kind:'audio'|'video', fallback?:string):Promise<ReviewMedia[]> => {
    const outputs=ready(kind);
    if(!outputs.length) {
      if(!fallback) return [];
      const inferred=previewKind(fallback,kind==='video' && surface==='image'?'image'
        :surface==='audio' && !audioUrl?'audio':kind);
      return [{kind:inferred,url:fallback,thumbUrl:inferred==='audio'?undefined:thumbUrl}];
    }
    const items=await Promise.all(outputs.map(async output=>{
      const [url,poster]=await Promise.all([read(output.url),kind==='video'?read(output.thumbUrl):undefined]);
      return url ? {kind,url,thumbUrl:poster,durationSec:output.durationSec,width:output.width,
        height:output.height,mimeType:output.mimeType} : null;
    }));
    return items.flatMap(item=>item?[item]:[]);
  };

  const [images,audio,videos]=await Promise.all([
    Promise.all((current.imageRenders??[]).map(async image=>{
      const [url,poster,previewUrl]=await Promise.all([read(image.url),read(image.thumbUrl),read(image.previewUrl)]);
      return url ? {kind:'image' as const,url,thumbUrl:poster??previewUrl,previewUrl,
        width:image.width,height:image.height,mimeType:image.mimeType} : null;
    })),
    variants('audio',audioUrl),
    variants('video',videoUrl),
  ]);
  const pictures=images.flatMap(image=>image?[image]:[]);
  // Legacy image jobs can repeat the primary render in video_url. Audio jobs
  // can instead deliver two distinct results, a track and a synchronised video.
  const ordered=surface==='audio'?[...audio,...videos,...pictures]
    :surface==='image'?[...pictures,...(pictures.length&&!ready('video').length?[]:videos),...audio]
    :[...videos,...pictures,...audio];
  const seen=new Set<string>();
  const media=ordered.filter(item=>{
    if(seen.has(item.url)) return false;
    seen.add(item.url);
    return true;
  });
  return {videoUrl,audioUrl,thumbUrl:thumbUrl??media[0]?.thumbUrl,media};
}
