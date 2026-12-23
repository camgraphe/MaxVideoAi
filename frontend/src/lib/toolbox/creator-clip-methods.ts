import type { CreatorAvailableProfile, CreatorToolId } from './creator-tools';

export const MOTION_PERFORMANCE = 'motion-happywan-reference-v1';
export const PRODUCT_RETOUCH = 'product-video-happywan-v1';
export const MOTION_GUIDANCE = 'motion-wan-reference-v1';
export const PRODUCT_RESTYLE = 'product-video-wan-v1';
export const MOTION_CONTROL = 'motion-kling-v3-v1';

export const LIP_PHOTO_EXTENDED = 'lip-photo-happywan-v1';
export const LIP_VIDEO_EXTENDED = 'lip-video-happywan-v1';

export function isExtendedLipProfile(id: string | undefined) {
  return id === LIP_PHOTO_EXTENDED || id === LIP_VIDEO_EXTENDED;
}

export function lipProfile(mode: string, extended: boolean) {
  if (extended) return mode === 'video' ? LIP_VIDEO_EXTENDED : LIP_PHOTO_EXTENDED;
  return mode === 'video' ? 'lip-video-wan-v1' : 'lip-photo-wan-v1';
}

export function isPerformanceProfile(toolId: CreatorToolId, profileId?: string) {
  return (toolId === 'motion-transfer' && profileId === MOTION_PERFORMANCE)
    || (toolId === 'product-video-editor' && profileId === PRODUCT_RETOUCH);
}

/** Only fresh web workspaces opt into the new methods. Replays always use the saved profile. */
export function creatorClipMethods(toolId: CreatorToolId, profiles: CreatorAvailableProfile[] | undefined, control: boolean) {
  if (toolId !== 'motion-transfer' && toolId !== 'product-video-editor') return [];
  const motion = toolId === 'motion-transfer';
  const preferred = motion ? MOTION_PERFORMANCE : PRODUCT_RETOUCH;
  const released = (id: string) => profiles?.some(profile => profile.id === id && profile.toolId === toolId && profile.deploymentGateOpen);
  return [
    ...(released(preferred) ? [preferred] : []),
    ...(motion && control && (!profiles || released(MOTION_CONTROL)) ? [MOTION_CONTROL] : []),
    motion ? MOTION_GUIDANCE : PRODUCT_RESTYLE,
  ];
}
