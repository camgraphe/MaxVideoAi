import type { AgentGenerationRecovery } from '@/server/agent-api/generation-status';
import type { AgentPrincipal } from '@/server/agent-api/principal';
import { createMcpMediaGrant, createMcpMediaLink, type McpMediaSource } from './media-link';

function isMp4(source: string) {
  return URL.canParse(source) && new URL(source).pathname.toLowerCase().endsWith('.mp4');
}

export function extractedFrameDownload(recovery: AgentGenerationRecovery, principal: AgentPrincipal) {
  const media = recovery.result;
  if (recovery.status !== 'completed' || media?.surface !== 'video' || media.lastFrameUrl || !isMp4(media.videoUrl)) return null;
  const grant = createMcpMediaGrant({
    principal, origin: recovery.library.url, url: media.videoUrl,
    source: {type: 'generation-last-frame', jobId: recovery.jobId},
  });
  return grant && {...grant, filename: frameFilename(recovery.jobId)};
}

export function frameFilename(jobId: string) {
  return 'maxvideoai-' + jobId.replace(/[^a-z0-9._-]+/gi, '-').slice(0, 96) + '-last-frame.jpg';
}

/** The link shown in chat reopens the signed-in viewer for the same saved result. */
export function withSavedVideoLink(recovery: AgentGenerationRecovery): AgentGenerationRecovery {
  if (!recovery.savedToLibrary || recovery.status !== 'completed' || recovery.result?.surface !== 'video') {
    return recovery;
  }
  const viewer = new URL(recovery.library.url);
  viewer.search = new URLSearchParams({ view: 'review', kind: 'video', job: recovery.jobId }).toString();
  return {
    ...recovery,
    openUrl: viewer.href,
    library: { ...recovery.library, url: viewer.href, label: 'Open this saved video in your MaxVideoAI library' },
  };
}

type FileRole = Extract<McpMediaSource, {type: 'generation-file'}>['role'];

function videoFile(recovery: AgentGenerationRecovery, principal: AgentPrincipal, role: FileRole, url: string | null | undefined) {
  if (!url || !URL.canParse(url)) return null;
  const extension = new URL(url).pathname.match(/\.([a-z0-9]{2,5})$/i)?.[1].toLowerCase();
  const id = recovery.jobId.replace(/[^a-z0-9._-]+/gi, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 96) || 'generation';
  const suffix = role === 'poster' || role === 'preview' ? '-' + role : role.startsWith('frame') ? '-last-frame' : '';
  const fallback = role === 'poster' || role.startsWith('frame') ? 'jpg' : 'mp4';
  const filename = `maxvideoai-${id}${suffix}.${extension ?? fallback}`;
  const grant = createMcpMediaGrant({
    principal, origin: recovery.library.url, url,
    source: {type: 'generation-file', jobId: recovery.jobId, role, filename},
  });
  return grant && {...grant, filename};
}

export function directoryVideoDownload(recovery: AgentGenerationRecovery, principal: AgentPrincipal, role: 'primary' | 'last_frame') {
  const media = recovery.result;
  if (recovery.status !== 'completed' || media?.surface !== 'video') return null;
  if (role === 'primary') return videoFile(recovery, principal, 'attachment', media.videoUrl);
  return media.lastFrameUrl ? videoFile(recovery, principal, 'frame-attachment', media.lastFrameUrl) : extractedFrameDownload(recovery, principal);
}

/** Keep the exact original independent of the playback derivative and the poster. */
export function withChatGptVideoPlayback(recovery: AgentGenerationRecovery, principal: AgentPrincipal): AgentGenerationRecovery {
  const media = recovery.result;
  if (recovery.status !== 'completed' || media?.surface !== 'video') return recovery;
  const source = media.playbackVideoUrl || media.videoUrl;
  const playback = isMp4(source) ? createMcpMediaLink({
    principal, origin: recovery.library.url, source: {type: 'generation-playback', jobId: recovery.jobId}, url: source,
  }) : null;
  const original = videoFile(recovery, principal, 'original', media.videoUrl);
  const poster = videoFile(recovery, principal, 'poster', media.thumbnailUrl);
  const preview = videoFile(recovery, principal, 'preview', media.previewUrl);
  const frame = media.lastFrameUrl ? videoFile(recovery, principal, 'frame', media.lastFrameUrl) : extractedFrameDownload(recovery, principal);
  return {...withSavedVideoLink(recovery), result: {
    ...media, videoUrl: original?.url ?? media.videoUrl, thumbnailUrl: poster?.url ?? media.thumbnailUrl,
    previewUrl: preview?.url ?? media.previewUrl,
    ...(playback && {playbackVideoUrl: playback}), ...(frame && {lastFrameUrl: frame.url}),
  }};
}
