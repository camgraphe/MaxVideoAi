import {frameFilename} from './generation-playback';
import {visibleGenerationMedia} from '@/server/owned-generation-video';
import {getGenerationStatus} from '@/server/generations/generation-status';
import {query} from '@/lib/db';
import {resolveStudioMedia} from '@/server/studio/media-resolver';
import {readOwnedCompletedTimelineExport} from '@/server/timeline-exports/media-access';
import {createSignedDownloadUrl,ownedMediaStorageKeyForUrl} from '@/server/storage';
import {mcpMediaPath,mcpMediaHash,primaryGenerationMediaUrl,verifyMcpMediaToken,type McpMediaClaims} from './media-link';

async function readSource(claims:McpMediaClaims):Promise<string|null> {
  const {source,userId} = claims;
  if (source.type === 'generation-file' || source.type === 'generation-playback' || source.type === 'generation-last-frame') {
    const frame = source.type === 'generation-last-frame' || (source.type === 'generation-file' && source.role.startsWith('frame'));
    const media = await visibleGenerationMedia(userId, source.jobId, frame);
    if (media?.surface !== 'video') return null;
    if (source.type === 'generation-playback') return media.playbackVideoUrl || media.videoUrl;
    if (source.type === 'generation-file') {
      if (source.role === 'poster') return media.thumbnailUrl;
      if (source.role === 'preview') return media.previewUrl;
      if (frame) return media.lastFrameUrl ?? null;
    }
    return media.videoUrl;
  }
  if(source.type==='generation') {
    const visible = await query<{job_id:string}>(
      'SELECT job_id FROM app_jobs WHERE job_id = $1 AND user_id = $2 AND hidden IS NOT TRUE LIMIT 1',
      [source.jobId,userId],
    );
    if(visible[0]?.job_id!==source.jobId)return null;
    const status = await getGenerationStatus({userId,jobId:source.jobId});
    if(status?.status!=='completed')return null;
    return primaryGenerationMediaUrl(status.result);
  }
  if(source.type==='export')return (await readOwnedCompletedTimelineExport({userId,exportId:source.exportId}))?.output_url??null;
  return (await resolveStudioMedia(userId,source)).url;
}

const VIDEO_TYPES: Record<string, string> = {
  mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm',
};
const IMAGE_TYPES: Record<string, string> = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', avif: 'image/avif', gif: 'image/gif',
};

function streamContentType(key: string, header: string | null, source: McpMediaClaims['source']) {
  const role = source.type === 'generation-file' ? source.role : 'playback';
  const image = role === 'poster' || role === 'frame' || role === 'frame-attachment';
  const types = image ? IMAGE_TYPES : VIDEO_TYPES;
  const extension = key.split('.').pop()?.toLowerCase() ?? '';
  const fallback = types[extension];
  const type = header?.split(';', 1)[0].trim().toLowerCase();
  if (!type || type === 'application/octet-stream' || type === 'binary/octet-stream') {
    return fallback ?? (role === 'attachment' ? 'application/octet-stream' : null);
  }
  if (type === 'application/mp4' && !image) return 'video/mp4';
  if (role === 'playback') return type === 'video/mp4' ? type : null;
  return Object.values(types).includes(type) ? type : null;
}

/** Cookie-free, exact-media capability, with the same bearer semantics as a presigned S3 read. */
export async function deliverMcpMediaLink(request:Request,dependencies:{
  now?:()=>number;readSource?:(claims:McpMediaClaims)=>Promise<string|null>;sign?:typeof createSignedDownloadUrl;
  fetchObject?:typeof fetch;
  extractFrame?:(key: string, signal: AbortSignal) => Promise<Buffer>;
}={}):Promise<Response> {
  const headers = {'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'};
  const denied = () => new Response(null,{status:404,headers});
  try {
    if(!['GET','HEAD'].includes(request.method) || request.url.length>8192)return denied();
    const url = new URL(request.url);
    if(url.searchParams.getAll('token').length!==1)return denied();
    for(const [key,value] of url.searchParams) {
      if(key!=='token' && (!/^utm_[a-z0-9_]{1,32}$/i.test(key) || value.length>256))return denied();
    }
    const now = dependencies.now??Date.now;
    const claims = verifyMcpMediaToken(url.searchParams.get('token')??'',url.origin,now());
    if(!claims || url.pathname !== mcpMediaPath(claims.source))return denied();
    const source = await (dependencies.readSource??readSource)(claims);
    const key = source && ownedMediaStorageKeyForUrl({url:source,userId:claims.userId});
    if(!key || mcpMediaHash(key)!==claims.mediaHash)return denied();
    // Recheck after the lookup; repeated opens cannot extend the original grant's deadline.
    const signingTime = now();
    const ttl = claims.exp-Math.ceil(signingTime/1000);
    if(ttl<1)return denied();
    if (claims.source.type === 'generation-last-frame') {
      const frameHeaders = {...headers, 'Content-Type': 'image/jpeg',
        'Content-Disposition': 'attachment; filename="' + frameFilename(claims.source.jobId) + '"'};
      if (request.method === 'HEAD') return new Response(null, {headers: frameHeaders});
      const extract = dependencies.extractFrame ?? (await import('@/server/exact-video-last-frame')).readOwnedLastFrameBytes;
      const bytes = await extract(key, request.signal);
      if (now() >= claims.exp * 1000) return denied();
      return new Response(new Uint8Array(bytes), {headers: frameHeaders});
    }
    const location = await (dependencies.sign??createSignedDownloadUrl)(key,{
      method:request.method as 'GET'|'HEAD',expiresInSeconds:ttl,signingDate:new Date(signingTime),
    });
    if(now()>=claims.exp*1000)return denied();
    if (claims.source.type === 'generation-playback' || claims.source.type === 'generation-file') {
      const range = request.headers.get('range');
      if (range && !/^bytes=(?:\d{1,16}-\d{0,16}|-\d{1,16})$/i.test(range)) {
        return new Response(null, {status: 416, headers});
      }
      const upstream = await (dependencies.fetchObject ?? fetch)(location, {
        method: request.method, cache: 'no-store', redirect: 'error', signal: request.signal,
        headers: range ? {Range: range} : {},
      });
      if (![200,206,416].includes(upstream.status)) {
        await upstream.body?.cancel();
        return denied();
      }
      if (upstream.status === 416) {
        await upstream.body?.cancel();
        const responseHeaders = new Headers(headers);
        const range = upstream.headers.get('Content-Range');
        if (range) responseHeaders.set('Content-Range', range);
        return new Response(null, {status: 416, headers: responseHeaders});
      }
      const mediaType = streamContentType(key, upstream.headers.get('content-type'), claims.source);
      if (!mediaType || now() >= claims.exp * 1000) {
        await upstream.body?.cancel();
        return denied();
      }
      const responseHeaders = new Headers(headers);
      responseHeaders.set('Content-Type', mediaType);
      if (claims.source.type === 'generation-file' && (claims.source.role === 'attachment' || claims.source.role === 'frame-attachment')) {
        responseHeaders.set('Content-Disposition', 'attachment; filename="' + claims.source.filename + '"');
      }
      for (const name of ['Content-Length', 'Content-Range', 'Accept-Ranges']) {
        const value = upstream.headers.get(name);
        if (value) responseHeaders.set(name, value);
      }
      return new Response(upstream.body, {status: upstream.status, headers: responseHeaders});
    }
    // Never append the incoming query to S3. 307 retains HEAD and Range semantics.
    return new Response(null,{status:307,headers:{...headers,Location:location}});
  } catch {return denied();}
}
