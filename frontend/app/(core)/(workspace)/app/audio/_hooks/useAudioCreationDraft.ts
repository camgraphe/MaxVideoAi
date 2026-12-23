'use client';
import { useEffect, useRef, useState } from 'react';
import { listenForGuestCreationLogin, consumeGuestCreationFromLocation } from '@/lib/guest-creation-continuation';
import { voiceOutputForModel, type AudioQualityMusicModel } from '@/lib/audio-generation';
import { acrossMusicVariants } from '../_lib/audio-sound-guide';
import { useAudioCreationScope } from './useAudioCreationScope';
import { AUDIO_CREATION_INTENTS, newAudioDraft, serializeAudioReference, repairAudioCreationDraft, type AudioCreationIntent, type AudioCreationDraft } from '@/lib/audio-creation';

type Drafts = Record<AudioCreationIntent, AudioCreationDraft>;
const defaults = (preferred?: AudioQualityMusicModel) => Object.fromEntries(AUDIO_CREATION_INTENTS.map(intent => [intent, newAudioDraft(intent, preferred)])) as Drafts;
// The old editor saved all default tabs after one visit, even those never opened.
// Retain any authored content, intentional duration or model, and every voice setting.
function unusedLegacyTab(intent: AudioCreationIntent, value: Record<string,unknown>, fresh: AudioCreationDraft) {
  return intent !== 'voice' && value.arrangementEdited === undefined && value.intensity === undefined
    && !value.prompt && !value.lyrics && !value.script && !value.reference && !value.soundModel
    && (value.durationSec == null || value.durationSec === fresh.durationSec)
    && (value.musicModel == null || value.musicModel === 'clip')
    && (value.mood == null || value.mood === fresh.mood) && (value.bpm == null || value.bpm === fresh.bpm);
}

/** Only a confirmed account may read/write drafts. Guests are session-only. */
export function useAudioCreationDraft(userId: string | null, intent: AudioCreationIntent, preferred?: AudioQualityMusicModel) {
  const scope = useAudioCreationScope(userId);
  const [state, setState] = useState<{ owner: typeof scope | null; drafts: Drafts }>({ owner: null, drafts: defaults(preferred) });
  const [saved, setSaved] = useState(false);
  const claimedGuest = useRef<{ owner: string; raw: string | null } | null>(null);
  useEffect(() => {
    if (userId || state.owner !== scope) return;
    return listenForGuestCreationLogin('/app/audio', () => JSON.stringify({ intent, draft: { ...state.drafts[intent], reference: null } }));
  }, [userId, state, scope, intent]);
  useEffect(() => {
    const drafts = defaults(preferred);
    if (userId) {
      try {
        if (claimedGuest.current?.owner !== userId) claimedGuest.current = { owner: userId, raw: consumeGuestCreationFromLocation('/app/audio') };
        const continuation = claimedGuest.current.raw;
        const guest = continuation ? JSON.parse(continuation) : null;
        const raw = JSON.parse(localStorage.getItem(`maxvideoai.audio.creation.v1:${userId}`) ?? 'null');
        if (raw?.version === 1) for (const key of AUDIO_CREATION_INTENTS) {
          const value = raw.drafts?.[key];
          if (!value || typeof value !== 'object' || unusedLegacyTab(key, value, drafts[key])) continue;
          // An absent soundModel on a saved draft selects the original song/ambience route.
          if (value.soundModel === undefined) drafts[key].soundModel = undefined;
          if (key === 'music' && value.musicModel === undefined) drafts[key].musicModel = 'clip';
          // Drafts from before the voice library have no separate return selection.
          if (key === 'voice' && value.catalogVoiceModel === undefined && typeof value.voiceModel === 'string') {
            drafts[key].catalogVoiceModel = value.voiceModel;
          }
          // Only known fields of the same primitive shape can enter state from storage.
          for (const field of Object.keys(drafts[key]) as Array<keyof AudioCreationDraft>) {
            if (field === 'reference') {
              if (key === 'voice' && value.reference) drafts[key].referenceRequired = true;
              if (value.reference && typeof value.reference.url === 'string' && /^https:\/\//.test(value.reference.url) && typeof value.reference.name === 'string') {
                const reference = serializeAudioReference(value.reference);
                drafts[key].reference = reference?.readAccessRef ? {...reference, readAccessExpiresAt: new Date(0).toISOString()} : reference;
              }
            } else if (typeof value[field] === typeof drafts[key][field]) Object.assign(drafts[key], { [field]: value[field] });
          }
        }
        if (guest && AUDIO_CREATION_INTENTS.includes(guest.intent) && guest.draft && typeof guest.draft === 'object') {
          const key = guest.intent as AudioCreationIntent;
          if (guest.draft.soundModel === undefined) drafts[key].soundModel = undefined;
          if (key === 'music' && guest.draft.musicModel === undefined) drafts[key].musicModel = 'clip';
          for (const field of Object.keys(drafts[key]) as Array<keyof AudioCreationDraft>) {
            if (field !== 'reference' && typeof guest.draft[field] === typeof drafts[key][field]) Object.assign(drafts[key], { [field]: guest.draft[field] });
          }
        }
        for (const key of AUDIO_CREATION_INTENTS) drafts[key] = repairAudioCreationDraft(key, drafts[key]);
      } catch { /* Corrupt or unavailable storage must not block creation. */ }
    }
    if (scope.isCurrent()) { setState({ owner: scope, drafts }); setSaved(false); }
  }, [userId, scope, preferred]);
  useEffect(() => {
    if (!userId || state.owner !== scope || !scope.isCurrent()) return;
    try { localStorage.setItem(`maxvideoai.audio.creation.v1:${userId}`, JSON.stringify({ version: 1, drafts: Object.fromEntries(Object.entries(state.drafts).map(([key, draft]) => [key, {...draft, referenceRequired: draft.referenceRequired || Boolean(draft.reference), reference: serializeAudioReference(draft.reference)}])) })); setSaved(true); }
    catch { setSaved(false); }
  }, [state, userId, scope]);
  const draft = state.owner === scope ? state.drafts[intent] : newAudioDraft(intent, preferred);
  const update = (patch: Partial<AudioCreationDraft>) => {
    if (!scope.isCurrent()) return;
    setState(previous => {
      if (!scope.isCurrent() || previous.owner !== scope) return previous;
      const current = previous.drafts[intent];
      const next = { ...current, ...patch };
      if (intent === 'voice' && (patch.voiceModel || patch.outputFormat || patch.sampleRate)) {
        Object.assign(next, voiceOutputForModel(next.voiceModel, next.outputFormat, next.sampleRate));
      }
      // Seed and Qwen presets can attach a sample without visiting “My voice”.
      // Capture the active voice only once, before the first reference is attached.
      if (intent === 'voice' && patch.reference && !current.reference && !current.referenceRequired) {
        next.catalogVoiceModel = patch.catalogVoiceModel ?? current.voiceModel;
      }
      if (intent === 'music' || intent === 'song') next.arrangementEdited = true;
      return { ...previous, drafts: { ...previous.drafts, [intent]: next } };
    });
  };
  const prepareArrangement = (target: 'music' | 'song') => {
    if ((intent !== 'music' && intent !== 'song') || intent === target || !scope.isCurrent()) return;
    setState(previous => {
      if (!scope.isCurrent() || previous.owner !== scope) return previous;
      const next = acrossMusicVariants(target, previous.drafts[intent], previous.drafts[target]);
      return next === previous.drafts[target] ? previous : { ...previous, drafts: { ...previous.drafts, [target]: next } };
    });
  };
  return { draft, update, prepareArrangement, saved: saved && state.owner === scope };
}
