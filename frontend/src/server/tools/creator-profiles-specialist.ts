import { AgentApiError } from '@/server/agent-api/errors';
import { CREATOR_PHOTO_FOCUS_PROFILE } from '@/lib/toolbox/creator-tools';
import { isCreatorLipVideoEnabled, isCreatorMotionControlEnabled, type PreparedCreatorProfile } from './creator-profiles';
import { CREATOR_LIP_SYNC_ENDPOINT, prepareCreatorLipSyncProvider, quoteCreatorLipSync } from './creator-profiles-lipsync';
import { CREATOR_MOTION_ENDPOINT, prepareCreatorMotionProvider, quoteCreatorMotion } from './creator-profiles-motion';

import { CREATOR_FOCUS_ENDPOINT, CREATOR_FOCUS_ENGINE, CREATOR_FOCUS_FIX_ID, isCreatorFocusFixEnabled } from './creator-focus-topaz';
import { CREATOR_PHOTO_FOCUS_ENDPOINT, CREATOR_PHOTO_FOCUS_ENGINE, creatorFocusSource, isCreatorPhotoFocusEnabled, prepareCreatorPhotoFocusProvider, quoteCreatorFocusFix, quoteCreatorPhotoFocus } from './creator-profiles-focus';
import type { ResolveServerPricingPolicyDependencies } from '@/server/pricing/resolve-pricing-policy';

type QuoteDependencies = { pricingPolicy?: ResolveServerPricingPolicyDependencies };

// Only these authored tool profiles can select a provider endpoint or billing domain.
const profiles = {
  [CREATOR_FOCUS_FIX_ID]: { engineId: CREATOR_FOCUS_ENGINE, label: 'Fix Video Focus · Topaz', provider: 'topaz', endpoint: CREATOR_FOCUS_ENDPOINT, isEnabled: isCreatorFocusFixEnabled, prepare: (prepared: PreparedCreatorProfile) => ({ endpoint: CREATOR_FOCUS_ENDPOINT, input: creatorFocusSource(prepared) }), quote: quoteCreatorFocusFix },
  [CREATOR_PHOTO_FOCUS_PROFILE]: { engineId: CREATOR_PHOTO_FOCUS_ENGINE, label: 'Fix Photo Focus · Topaz', provider: 'fal', endpoint: CREATOR_PHOTO_FOCUS_ENDPOINT, isEnabled: isCreatorPhotoFocusEnabled, prepare: prepareCreatorPhotoFocusProvider, quote: quoteCreatorPhotoFocus },
  'lip-video-latentsync-v1': { engineId:'toolbox-lip-sync',label:'Lip Sync · LatentSync',provider:'fal',endpoint:CREATOR_LIP_SYNC_ENDPOINT,isEnabled:isCreatorLipVideoEnabled,prepare:prepareCreatorLipSyncProvider,quote:(prepared: PreparedCreatorProfile, dependencies: QuoteDependencies) => quoteCreatorLipSync(prepared.expectedDurationSec!, dependencies) },
  'motion-kling-v3-v1': { engineId:'toolbox-motion-control',label:'Motion Transfer · Kling V3',provider:'fal',endpoint:CREATOR_MOTION_ENDPOINT,isEnabled:isCreatorMotionControlEnabled,prepare:prepareCreatorMotionProvider,quote:(prepared: PreparedCreatorProfile, dependencies: QuoteDependencies) => quoteCreatorMotion(prepared.expectedDurationSec!, dependencies) },
} as const;
export function creatorSpecialistProfile(id:string) {
  if(!Object.hasOwn(profiles,id))throw new AgentApiError('ENGINE_UNAVAILABLE','This specialist profile requires qualification.');
  return profiles[id as keyof typeof profiles];
}
export function prepareCreatorSpecialistProvider(prepared:PreparedCreatorProfile){return creatorSpecialistProfile(prepared.profile.id).prepare(prepared);}
export type CreatorSpecialistRequest=ReturnType<typeof prepareCreatorSpecialistProvider>;
export const isCreatorSpecialistProfile=(id:string)=>Object.hasOwn(profiles,id);
export const isCreatorSpecialistEndpoint=(endpoint:string)=>Object.values(profiles).some(profile=>profile.endpoint===endpoint);
