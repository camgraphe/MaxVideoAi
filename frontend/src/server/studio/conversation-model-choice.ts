import { getModelRoster } from '@/lib/model-roster';
import { AUDIO_PACK_VALUES, AUDIO_SOUND_MODELS, AUDIO_SOUND_ROUTES, AUDIO_VOICE_MODEL_LABELS, getAudioPackConfig } from '@/lib/audio-generation';

// Compare user-visible names, family names and engine IDs on word boundaries.
function words(value: string) {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

const roster = getModelRoster();
const names = new Set(roster.flatMap(model =>
  [model.engineId, model.marketingName, model.family ?? ''].filter(Boolean).map(words),
));
const families = new Map(roster.map(model => [model.engineId, words(model.family ?? '')]));
const familyNames = new Set(families.values());
const spellings = new Map<string, Set<string>>();
for (const model of roster) {
  for (const spelling of [words(model.engineId), words(model.marketingName)]) {
    const ids = spellings.get(spelling) ?? new Set<string>();
    ids.add(model.engineId);
    spellings.set(spelling, ids);
  }
}

// Match complete catalogue names, longest first so the family name inside an edition is not a second offer.
const offeredName = new RegExp('\\b(?:' + [...spellings.keys()].sort((a,b) => b.length-a.length).join('|') + ')\\b', 'gu');

/** A full name may differ in punctuation. A family alone never substitutes for a model ID. */
export function studioModelIdFromSpelling(value: string, selectedModelId?: string) {
  const name = words(value);
  if (selectedModelId && families.get(selectedModelId) === name) return selectedModelId;
  if (families.has(value) || familyNames.has(name)) return value;
  const matches = spellings.get(name);
  return matches?.size === 1 ? [...matches][0] : value;
}

type AudioChoice = { soundModel?: typeof AUDIO_SOUND_MODELS[number]; mode?: typeof AUDIO_PACK_VALUES[number]; voiceModel?: keyof typeof AUDIO_VOICE_MODEL_LABELS; musicModel?: 'clip' | 'pro' | 'lyria-3.5' | 'lyria-4' };
const audioChoices = new Map<string, AudioChoice>();
for (const mode of AUDIO_PACK_VALUES) {
  const pack = getAudioPackConfig(mode);
  names.add(words(pack.engineId));
  names.add(words(pack.label));
  for (const name of [pack.engineId, pack.label]) audioChoices.set(words(name), {mode});
}
for (const [voiceModel, label] of Object.entries(AUDIO_VOICE_MODEL_LABELS)) {
  for (const name of [label, label.replace(/\s+\d+(?:\.\d+)*$/, '')]) audioChoices.set(words(name), {voiceModel:voiceModel as keyof typeof AUDIO_VOICE_MODEL_LABELS});
  names.add(words(label));
  names.add(words(label.replace(/\s+\d+(?:\.\d+)*$/, '')));
}

for (const soundModel of AUDIO_SOUND_MODELS) {
  const name = words(AUDIO_SOUND_ROUTES[soundModel].label);
  names.add(name);
  audioChoices.set(name, { soundModel });
}
for (const [voiceModel, aliases] of [
  ['minimax-2.8-hd', ['MiniMax 2.8 HD']],
  ['minimax-2.8-turbo', ['MiniMax 2.8 Turbo']],
  ['eleven-v4-turbo', ['ElevenLabs v4 Turbo']],
  ['qwen3-1.7b', ['Qwen', 'Qwen3 TTS']],
] as const) for (const alias of aliases) {
  names.add(words(alias));
  audioChoices.set(words(alias), { voiceModel });
}
for (const name of ['Lyria 4', 'Google Lyria 4']) {
  names.add(words(name));
  audioChoices.set(words(name), { musicModel: 'lyria-4' });
}
for (const name of ['Lyria 3.5', 'Google Lyria 3.5']) {
  names.add(words(name));
  audioChoices.set(words(name), { musicModel: 'lyria-3.5' });
}
audioChoices.set(words('Seed Audio'), { voiceModel: 'seed-1.5' });
for (const musicModel of ['clip', 'pro'] as const) {
  for (const name of ['Google Lyria 3 ' + musicModel, 'Lyria 3 ' + musicModel]) {
    names.add(words(name));
    audioChoices.set(words(name), {musicModel});
  }
}

export function studioRevisionModel(choice: string) {
  const name = words(choice);
  const audio = audioChoices.get(name);
  if (audio) return {audio};
  const ids = spellings.get(name);
  return ids?.size === 1 ? {modelId:[...ids][0]} : undefined;
}

export function studioModelChoice(message: string) {
  if (message.length > 160) return null;
  const choice = words(message)
    .replace(/^(?:oui|yes|si|ok) /, '')
    .replace(/^(?:non |no )?(?:plutot |mejor |instead use )/, '')
    .replace(/ (?:instead|plutot|en su lugar)$/, '')
    .replace(/^(?:je (?:prefererais|prefere|voudrais|veux)|i (?:would |d )?(?:prefer|rather|like)|preferiria|prefiero|me gustaria) (?:faire (?:ca|cela) (?:avec|sur)|(?:to )?(?:do (?:this|that|it) (?:with|using)|use|go with)|(?:hacerlo|hacer eso) con) /, '')
    .replace(/^(?:je (?:choisis|prends|prefere|prefererais|veux)|allons y avec|partons sur|va pour|avec|i (?:choose|prefer|want)|let s (?:use|go with)|go with|switch to|change to|use|cambia a|elijo|prefiero|quiero|con) /, '')
    .replace(/ (?:s il (?:te|vous) plait|svp|merci|please|por favor|gracias)$/, '');
  return names.has(choice) ? choice : null;
}

export function offeredStudioModel(reply: string, choice: string) {
  const normalized = ' ' + words(reply) + ' ';
  if (!normalized.includes(' ' + choice + ' ') || askedToReattach(reply)) return false;
  return /\b(?:lequel|laquelle|quel modele|choisi\w*|choix|prefer\w*|souhait\w*|veux tu|voulez vous|which|choose|pick|select|would you like|shall i|should i|quieres|prefier\w*|cual|elige|elegir|que modelo)\b/.test(normalized)
    || (reply.includes('?') && /\b(?:prepar\w*|go with|on part sur)\b/.test(normalized));
}

export function studioOfferedModelId(reply: string, choice: string) {
  const selected = new Set<string>();
  for (const match of words(reply).matchAll(offeredName)) {
    const name = match[0];
    for (const id of spellings.get(name) ?? []) {
      if (name === choice || name.startsWith(choice + ' ') || words(id) === choice || families.get(id) === choice) {
        selected.add(id);
      }
    }
  }
  return selected.size === 1 ? [...selected][0] : undefined;
}

export function sameStudioModelChoice(message: string, choice: string) {
  const previous = studioModelChoice(message);
  return !!previous && (previous === choice || choice.startsWith(previous + ' ') || previous.startsWith(choice + ' '));
}

export function askedToReattach(reply: string) {
  const text = words(reply);
  return /\b(?:renvoy\w*|renvoi\w*|rattache\w*|reattach\w*|reupload\w*|resend)\b/.test(text)
    || /\b(?:joindre|joins|joignez|attacher|attach|upload|adjunt\w*|subir)\b.{0,65}\b(?:a nouveau|encore|again|de nuevo|otra vez)\b/.test(text)
    || /\b(?:veuillez|merci de|please|can you|could you|vuelve a|puedes|por favor)\b.{0,28}\b(?:joindre|attach|upload|adjuntar|subir)\b/.test(text);
}

export function fileSetAside(message: string) {
  const text = words(message);
  return /\b(?:pour plus tard|for later|para (?:mas tarde|despues))\b/.test(text) &&
    !/\b(?:mais|but|pero|maintenant|now|ahora|plutot|instead|en vez)\b/.test(text);
}
