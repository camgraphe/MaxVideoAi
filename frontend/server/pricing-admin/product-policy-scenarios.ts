import { isLyria4Configured } from '@/server/audio/providers/gemini-lyria';
import { AUDIO_SOUND_ROUTES, AUDIO_SMALL_SFX_MAX_DURATION_SEC, AUDIO_SFX_MAX_DURATION_SEC, AUDIO_ACE_MIN_DURATION_SEC, AUDIO_CINEMATIC_MAX_DURATION_SEC } from '@/lib/audio-generation';
import { AUDIO_VOICE_MODEL_LABELS, AUDIO_CHARACTER_ROUTES, AUDIO_PACK_VALUES, AUDIO_LYRIA3_PRO_DURATION_OPTIONS_SEC, getAudioPackConfig, buildAudioPricingPresentation, type AudioPricingInput } from '@/lib/audio-generation';
import { getFalEngineById } from '@/config/falEngines';
import { buildPublicPricingFacts } from '@/lib/pricing-public-facts';
import type { PricingAuditScenario } from '@/lib/pricing-audit/types';
import { FINISHING_TOOL_IDS, FINISHING_QUALITY_CHOICES, defaultFinishingSettings, finishingSettingsSchemas, isFinishingToolId } from '@/lib/toolbox/finishing';
import { estimateFinishingVendorBudget } from '@/server/tools/finishing-providers';
import { RECAST_PRICING_SELECTOR } from '@/lib/character-recast-pricing';

export function buildRecastPolicyScenarios(outputDurations: readonly number[] = [2, 5, 10, 15, 30]): PricingAuditScenario[] {
  return ['480p', '720p', '1080p'].flatMap(outputResolution => outputDurations.flatMap(durationSec =>
    [0, 3.25, 5, 15].filter(source => !source || source + durationSec <= 30).map(inputVideoDurationSec => ({
      id: `admin-recast:${outputResolution}:${durationSec}:${inputVideoDurationSec}`, surface: 'tool' as const,
      ...RECAST_PRICING_SELECTOR, durationSec, membershipTier: 'member' as const, compatibilityProfile: 'standard',
      input: { adminProduct: 'recast', outputResolution, hasVideoInput: inputVideoDurationSec > 0, inputVideoDurationSec,
        scenarioLabel: `Recast · ${outputResolution} · ${durationSec} s output · ${inputVideoDurationSec ? `${inputVideoDurationSec} s source` : 'no source video'}` },
    }))));
}

/** Representative prices, including block boundaries. This is not a continuous coverage certificate. */
function buildFinishingPolicyScenarios(): PricingAuditScenario[] {
  const scenarios: PricingAuditScenario[] = [];
  for (const toolId of FINISHING_TOOL_IDS) for (const quality of FINISHING_QUALITY_CHOICES[toolId]) {
    const options = toolId === 'restore-video' ? [{ outputResolution: '1080p' }, { outputResolution: '4k' }]
      : toolId === 'smooth-motion' ? [{ targetFps: 60 }, { targetFps: 120 }] : [{}];
    for (const [width, height] of [[1280, 720], [1920, 1080], [3840, 2160]]) for (const fps of [30, 60]) {
      for (const durationSec of [5, 10, 10.01, 30, 60]) for (const option of options) {
        if ('targetFps' in option && Number(option.targetFps) <= fps) continue;
        scenarios.push({ id: `admin-finishing:${toolId}:${quality}:${width}x${height}:${fps}:${durationSec}:${Object.values(option).join('')}`,
          surface: 'tool', engineId: 'toolbox-finishing', mode: `${toolId}:${quality}`, resolution: 'video',
          durationSec, membershipTier: 'member', compatibilityProfile: 'standard',
          input: { adminProduct: 'finishing', toolId, quality, width, height, fps, ...option,
            scenarioLabel: `${toolId.replaceAll('-', ' ')} · ${quality} · ${durationSec} s · ${width} × ${height} · ${fps} fps${'outputResolution' in option ? ` → ${option.outputResolution}` : 'targetFps' in option ? ` → ${option.targetFps} fps` : ''}` } });
      }
    }
  }
  return scenarios;
}

/** Authored comparison inputs only; commercial amounts stay in the canonical quote. */
export function buildAdminAudioReferenceInputs(durationSec: number, env = process.env) {
  return AUDIO_PACK_VALUES.flatMap((pack) => {
    const config = getAudioPackConfig(pack);
    const variants: Array<Partial<AudioPricingInput> & { label: string }> = pack === 'music_only'
      ? [{ musicModel: 'clip', label: 'Lyria 3 Clip' }, { musicModel: 'pro', label: 'Lyria 3 Pro' }]
      : config.includesVoice ? [{ voiceModel: 'seed', voiceMode: 'standard', label: 'Seed Audio' },
        { voiceModel: 'seed', voiceMode: 'clone', label: 'Seed Audio reference voice' },
        { voiceModel: 'minimax', voiceMode: 'standard', script: 'a'.repeat(1000), label: 'MiniMax Speech HD · 1,000 characters' },
        { voiceModel: 'eleven-v4', voiceMode: 'standard', script: 'a'.repeat(1000), label: 'Eleven v4 · 1,000 characters' }]
        : [{ label: config.label }];
    // Append within each pack. Audit history keys include the original scenario index.
    if (pack === 'music_only') {
      variants.push({ musicModel:'lyria-3.5', label:'Lyria 3.5' });
      if (isLyria4Configured(env)) variants.push({ musicModel:'lyria-4', label:AUDIO_SOUND_ROUTES['lyria-4'].label });
    }
    const sounds = pack === 'song' ? ['minimax-music-3','ace-step'] as const
      : pack === 'ambience_only' || pack === 'sfx_only' ? ['stable-audio-3','stable-audio-3-small-sfx'] as const : [];
    for (const soundModel of sounds) variants.push({soundModel, label:AUDIO_SOUND_ROUTES[soundModel].label});
    if (config.requiresVideo) variants.push({soundModel:'mirelo-2.1',label:'Mirelo SFX 2.1 Stereo'});
    if (config.includesVoice) {
      variants.push({voiceModel:'seed-1.5',voiceMode:'standard',label:'Seed Audio 1.5'});
      for (const voiceModel of Object.keys(AUDIO_CHARACTER_ROUTES) as (keyof typeof AUDIO_CHARACTER_ROUTES)[]) {
        variants.push({voiceModel,voiceMode:'standard',script:'a'.repeat(1000),label:AUDIO_VOICE_MODEL_LABELS[voiceModel]});
      }
      variants.push({voiceModel:'qwen3-1.7b',voiceMode:'clone',voiceSampleSeconds:10,script:'a'.repeat(1000),label:'Qwen3 TTS · 10 s reference'});
    }
    return variants.map(({ label, ...variant }, index) => {
      const seconds = pack === 'song' && !variant.soundModel ? 3
        : variant.soundModel === 'ace-step' ? Math.max(AUDIO_ACE_MIN_DURATION_SEC, durationSec)
        : config.requiresVideo ? Math.min(AUDIO_CINEMATIC_MAX_DURATION_SEC, durationSec)
        : pack === 'sfx_only' ? Math.min(AUDIO_SFX_MAX_DURATION_SEC, durationSec)
        : variant.soundModel === 'stable-audio-3-small-sfx' ? Math.min(AUDIO_SMALL_SFX_MAX_DURATION_SEC,durationSec)
        : pack === 'music_only' && variant.musicModel === 'clip' ? 30
        : pack === 'music_only' ? AUDIO_LYRIA3_PRO_DURATION_OPTIONS_SEC.find((value) => value >= durationSec) ?? 184 : durationSec;
      return { id: `audio:${pack}:${index}`, label: `${config.label}${label === config.label ? '' : ` · ${label}`}`,
        input: { pack, durationSec: seconds, musicEnabled: config.defaultMusicEnabled, mood: 'epic', ...variant } as AudioPricingInput };
    });
  });
}

export function buildLiveProductPolicyScenarios(): PricingAuditScenario[] {
  const audio = new Map<string, PricingAuditScenario>();
  for (const duration of [3, 5, 10, 30, 60, 120, 184]) for (const { id, input } of buildAdminAudioReferenceInputs(duration)) {
    const scenarioId = `admin-${id}:${input.durationSec}`;
    audio.set(scenarioId, { id: scenarioId, surface: 'audio', engineId: 'audio-generation', mode: input.pack,
      resolution: 'audio', durationSec: input.durationSec, membershipTier: 'member', input: { ...input, adminProduct: 'audio' } as PricingAuditScenario['input'] });
  }
  const boards: PricingAuditScenario[] = (['storyboard', 'storyboard_edit'] as const).flatMap((mode) =>
    (['hd', '4k', 'ultra'] as const).map((resolution) => ({ id: `admin-storyboard:${mode}:${resolution}`, surface: 'tool',
      engineId: 'storyboarder', mode, resolution, durationSec: 1, membershipTier: 'member', input: { adminProduct: 'storyboard' } })));
  return [...audio.values(), ...boards, ...buildFinishingPolicyScenarios(), ...buildRecastPolicyScenarios()];
}

export function buildLiveProductPolicyFacts(scenario: PricingAuditScenario) {
  if (scenario.input.adminProduct === 'recast') {
    const engine = getFalEngineById('wan-3-prime')?.engine;
    if (!engine) return null;
    // Authored scenarios need supplier facts, not a live public quote or policy reader.
    const facts = buildPublicPricingFacts({ engine, mode: 'ref2v', durationSec: scenario.durationSec!,
      resolution: String(scenario.input.outputResolution), hasVideoInput: scenario.input.hasVideoInput === true,
      inputVideoDurationSec: Number(scenario.input.inputVideoDurationSec), aspectRatio: '16:9', useStandardDefinitionFacts: true });
    return { ...facts.facts, engineId: scenario.engineId };
  }
  if (scenario.input.adminProduct === 'finishing') {
    const toolId = String(scenario.input.toolId);
    if (!isFinishingToolId(toolId)) throw new Error('Unknown finishing pricing scenario.');
    const settings = finishingSettingsSchemas[toolId].parse({ ...defaultFinishingSettings(toolId), quality: scenario.input.quality,
      ...(toolId === 'restore-video' ? { resolution: scenario.input.outputResolution } : {}),
      ...(toolId === 'smooth-motion' ? { fps: scenario.input.targetFps } : {}) });
    const budgetUsd = estimateFinishingVendorBudget(toolId, settings, { width: Number(scenario.input.width),
      height: Number(scenario.input.height), fps: Number(scenario.input.fps), durationSec: scenario.durationSec! });
    return { engineId: scenario.engineId, currency: 'USD', vendorSubtotalExactCents: budgetUsd * 100, unit: 'video', quantity: 1 };
  }
  if (scenario.input.adminProduct === 'audio') {
    const input = { ...scenario.input, pack: scenario.mode, durationSec: scenario.durationSec } as AudioPricingInput;
    const facts = buildAudioPricingPresentation(input);
    return { engineId: scenario.engineId, currency: 'USD', vendorSubtotalExactCents: facts.vendorSubtotalCents,
      unit: facts.base.unit ?? 'audio', quantity: facts.durationSec };
  }
  if (scenario.input.adminProduct === 'storyboard') {
    const engine = getFalEngineById('gpt-image-2')!.engine;
    const { base } = buildPublicPricingFacts({ engine, durationSec: 1, mode: scenario.mode === 'storyboard_edit' ? 'i2i' : 't2i',
      resolution: scenario.resolution === 'hd' ? '1920x1080' : '3840x2160', quality: scenario.resolution === 'ultra' ? 'high' : 'medium',
      referenceImageCount: scenario.mode === 'storyboard_edit' ? 1 : 0 });
    // Storyboard's canonical projection bills the underlying image base, not its retail total.
    return { engineId: scenario.engineId, currency: 'USD', vendorSubtotalExactCents: base.amountCents,
      unit: base.unit ?? 'image', quantity: base.seconds };
  }
  return null;
}
