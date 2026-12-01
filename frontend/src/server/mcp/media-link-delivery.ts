import {frameFilename} from './generation-playback';
import {visibleGenerationMedia} from '@/server/owned-generation-video';
import {getGenerationStatus} from '@/server/generations/generation-status';
import {query} from '@/lib/db';
import {resolveStudioMedia} from '@/server/studio/media-resolver';
import {readOwnedCompletedTimelineExport} from '@/server/timeline-exports/media-access';
import {createSignedDownloadUrl,ownedMediaStorageKeyForUrl} from '@/server/storage';
import {MCP_MEDIA_LINK_PATH,mcpMediaHash,primaryGenerationMediaUrl,verifyMcpMediaToken,type McpMediaClaims} from './media-link';

async function readSource(claims:McpMediaClaims):Promise<string|null> {
  const {source,userId} = claims;
  if (source.type === 'generation-playback' || source.type === 'generation-last-frame') {
    const media = await visibleGenerationMedia(userId, source.jobId, source.type === 'generation-last-frame');
    if (media?.surface !== 'video') return null;
    return source.type === 'generation-last-frame' ? media.videoUrl : media.playbackVideoUrl || media.videoUrl;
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
    if(url.pathname!==MCP_MEDIA_LINK_PATH || url.searchParams.getAll('token').length!==1)return denied();
    for(const [key,value] of url.searchParams) {
      if(key!=='token' && (!/^utm_[a-z0-9_]{1,32}$/i.test(key) || value.length>256))return denied();
    }
    const now = dependencies.now??Date.now;
    const claims = verifyMcpMediaToken(url.searchParams.get('token')??'',url.origin,now());
    if(!claims)return denied();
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
    if (claims.source.type === 'generation-playback') {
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
      const mediaType = upstream.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase();
      if (mediaType && !['video/mp4', 'application/mp4', 'application/octet-stream', 'binary/octet-stream'].includes(mediaType)) {
        await upstream.body?.cancel();
        return denied();
      }
      const responseHeaders = new Headers(headers);
      // This grant is issued only for our known MP4 playback; legacy objects can be stored as generic binary.
      responseHeaders.set('Content-Type', 'video/mp4');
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
