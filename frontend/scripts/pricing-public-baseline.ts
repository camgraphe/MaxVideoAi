import { readFile } from 'node:fs/promises';
import { isDeepStrictEqual } from 'node:util';

const DETERMINISTIC_ENV_KEYS = [
  'DATABASE_URL',
  'LUMARAY2_BASE_5S_540P_USD',
  'LUMARAY2_FLASH_BASE_5S_540P_USD',
  'LUMARAY2_MODIFY_PER_SECOND_USD',
  'LUMARAY2_FLASH_MODIFY_PER_SECOND_USD',
  'LUMARAY2_REFRAME_PER_SECOND_USD',
  'LUMARAY2_FLASH_REFRAME_PER_SECOND_USD',
] as const;

async function main(): Promise<void> {
  for (const key of DETERMINISTIC_ENV_KEYS) delete process.env[key];
  const collector = await import('./pricing-public-baseline-collector');
  const rows = await collector.collectPublicPricingProjectionRows();
  const fixturePath = new URL('../../tests/fixtures/pricing-public-projections.v1.json', import.meta.url);
  // The committed fixture remains the historical pre-retirement evidence.
  // Compare live stale-tier rows to the independently frozen standard-tier row,
  // preserving every other field and all scenarios without a tier dimension.
  if (process.argv.includes('--write')) {
    throw new Error('The historical public pricing fixture is frozen; do not regenerate it for membership retirement.');
  }
  const fixture = JSON.parse(await readFile(fixturePath, 'utf8')) as { rows: typeof rows };
  const launchAdditions = JSON.parse(
    await readFile(
      new URL('../../tests/fixtures/gpt-image-2-5-public-pricing-launch-2026-09-15.json', import.meta.url),
      'utf8',
    ),
  ) as { rows: typeof rows };
  const fluxMaxLaunch = JSON.parse(await readFile(
    new URL('../../tests/fixtures/flux-3-max-public-pricing-launch-2026-10-20.json', import.meta.url), 'utf8',
  )) as { rows: typeof rows };
  const nano21Launch = JSON.parse(await readFile(
    new URL('../../tests/fixtures/nano21-fixed-public-pricing-launch-2026-10-27.json', import.meta.url), 'utf8',
  )) as { rows: typeof rows };
  const seedreamLaunch = JSON.parse(await readFile(
    new URL('../../tests/fixtures/seedream-fixed-public-pricing-launch-2026-11-13.json', import.meta.url), 'utf8',
  )) as { rows: typeof rows };
  if (seedreamLaunch.rows.length !== 18 || new Set(seedreamLaunch.rows.map(row => row.id)).size !== 18
    || seedreamLaunch.rows.some(row => !['seedream-5-5', 'seedream-5-0-flash'].includes(row.engineId)
      || (row.id.endsWith(':quantity-4') ? row.status !== 'unavailable'
        : row.status !== 'exact' || row.customerTotalCents !== (row.engineId === 'seedream-5-5'
          && (row.id.startsWith('image-estimate:') || row.id.startsWith('model-page:') || row.id.endsWith(':high')) ? 6 : 3)))) {
    throw new Error('Invalid Seedream fixed customer-price launch matrix.');
  }
  const klingImageLaunch = JSON.parse(await readFile(
    new URL('../../tests/fixtures/kling-image-v4-public-pricing-2026-11-20.json', import.meta.url), 'utf8',
  )) as { rows: typeof rows };
  if (klingImageLaunch.rows.length !== 9 || new Set(klingImageLaunch.rows.map(row => row.id)).size !== 9
    || klingImageLaunch.rows.some(row => row.engineId !== 'kling-image-v4' || row.status !== 'unavailable'
      || row.customerTotalCents !== undefined)) throw new Error('Kling Image launch cannot introduce an offline fallback price.');
  const novemberImageAdmission = JSON.parse(await readFile(
    new URL('../../tests/fixtures/nov05-functional-image-public-projections-2026-11-06.json', import.meta.url), 'utf8',
  )) as { rows: typeof rows };
  if (!isDeepStrictEqual(novemberImageAdmission.rows, ['flare', 'sunburst'].map(variant => ({
    id: `image-estimate:gpt-image-2-6-${variant}:default`, surface: 'image-estimate',
    engineId: `gpt-image-2-6-${variant}`, status: 'unavailable',
  })))) throw new Error('GPT Image 2.6 admission cannot introduce an offline fallback price.');
  const novemberMarketing = JSON.parse(await readFile(
    new URL('../../tests/fixtures/nov06-model-marketing-public-projections-2026-11-06.json', import.meta.url), 'utf8',
  )) as { rows: typeof rows };
  const novemberModelIds = ['gpt-image-2-6-flare', 'gpt-image-2-6-sunburst', 'kling-v4-flash'];
  const novemberMarketingIds = [
    ...novemberModelIds.flatMap(modelId => ['member', 'plus', 'pro'].map(tier => `estimator:${modelId}:${tier}:default`)),
    ...novemberModelIds.map(modelId => `json-ld:${modelId}:offer`),
    ...novemberModelIds.map(modelId => `model-page:${modelId}:default`),
    ...novemberModelIds.slice(0, 2).flatMap(modelId => ['high', 'quantity-4', 'standard'].map(preset => `pricing-hub-image:${modelId}:${preset}`)),
    ...['10s-1080p', '10s-1080p-audio', '10s-720p', '4k-route', '5s-720p', '8s-1080p', 'entry-route']
      .map(preset => `pricing-hub-video:kling-v4-flash:${preset}`),
  ];
  if (!isDeepStrictEqual(novemberMarketing.rows, novemberMarketingIds.map(id => ({
    id, surface: id.split(':')[0], engineId: id.split(':')[1], status: 'unavailable',
  })))) throw new Error('November model discovery cannot introduce an offline fallback price.');
  const seedanceFlash = JSON.parse(await readFile(
    new URL('../../tests/fixtures/seedance-25-flash-public-projections-2026-11-14.json', import.meta.url), 'utf8',
  )) as { rows: typeof rows };
  const flashPublicIds = [
    ...['member', 'plus', 'pro'].map(tier => `estimator:seedance-2-5-flash:${tier}:default`),
    'json-ld:seedance-2-5-flash:offer', 'model-page:seedance-2-5-flash:default',
    ...['10s-1080p', '10s-1080p-audio', '10s-720p', '4k-route', '5s-720p', '8s-1080p', 'entry-route']
      .map(preset => `pricing-hub-video:seedance-2-5-flash:${preset}`),
  ];
  if (!isDeepStrictEqual(seedanceFlash.rows, flashPublicIds.map(id => ({
    id, surface: id.split(':')[0], engineId: 'seedance-2-5-flash', status: 'unavailable',
  })))) throw new Error('Flash publication requires an active customer tariff; no offline fallback price.');
  const happyWanLaunch = JSON.parse(await readFile(
    new URL('../../tests/fixtures/happywan-public-projections-2026-12-07.json', import.meta.url), 'utf8',
  )) as { rows: typeof rows };
  const videoLaunchPublicIds = (engineId: string) => [
    ...['member', 'plus', 'pro'].map(tier => `estimator:${engineId}:${tier}:default`),
    `json-ld:${engineId}:offer`, `model-page:${engineId}:default`,
    ...['10s-1080p', '10s-1080p-audio', '10s-720p', '4k-route', '5s-720p', '8s-1080p', 'entry-route']
      .map(preset => `pricing-hub-video:${engineId}:${preset}`),
  ];
  const { getRuntimeModelById } = await import('../config/model-runtime');
  const seedance26 = JSON.parse(await readFile(
    new URL('../../tests/fixtures/seedance-26-public-projections-2026-12-17.json', import.meta.url), 'utf8',
  )) as { rows: typeof rows };
  const expected26 = ['seedance-2-6', 'seedance-2-6-flash'].flatMap(videoLaunchPublicIds);
  if (!isDeepStrictEqual(seedance26.rows, expected26.map(id => ({
    id, surface: id.split(':')[0], engineId: id.split(':')[1], status: 'unavailable',
  })))) throw new Error('Seedance 2.6 offline projections cannot advertise a price without a tariff.');
  const released26 = seedance26.rows.filter(row => getRuntimeModelById(row.engineId)?.publication.pricing.published);
  const happyWanPublicIds = ['happywan', 'happywan-prime'].flatMap(videoLaunchPublicIds);
  if (!isDeepStrictEqual(happyWanLaunch.rows, happyWanPublicIds.map(id => ({
    id, surface: id.split(':')[0], engineId: id.split(':')[1], status: 'unavailable',
  })))) throw new Error('HappyWan public prices require an active customer tariff.');
  const magiLaunch = JSON.parse(await readFile(
    new URL('../../tests/fixtures/magi-2-public-projections-2026-12-12.json', import.meta.url), 'utf8',
  )) as { rows: typeof rows };
  const magiPublicIds = videoLaunchPublicIds('magi-2');
  if (!isDeepStrictEqual(magiLaunch.rows, magiPublicIds.map(id => ({
    id, surface: id.split(':')[0], engineId: 'magi-2', status: 'unavailable',
  })))) throw new Error('MAGI-2 public prices require an active customer tariff.');
  const klingV45Launch = JSON.parse(await readFile(
    new URL('../../tests/fixtures/kling-v4-5-preview-public-projections-2026-12-22.json', import.meta.url), 'utf8',
  )) as { rows: typeof rows };
  if (!isDeepStrictEqual(klingV45Launch.rows, videoLaunchPublicIds('kling-v4-5-preview').map(id => ({
    id, surface: id.split(':')[0], engineId: 'kling-v4-5-preview', status: 'unavailable',
  })))) throw new Error('Kling 4.5 Preview public prices require an active customer tariff.');
  const nanoBanana3Launch = JSON.parse(await readFile(
    new URL('../../tests/fixtures/nano-banana-3-public-projections-2026-12-09.json', import.meta.url), 'utf8',
  )) as { rows: typeof rows };
  if (nanoBanana3Launch.rows.length !== 9 || new Set(nanoBanana3Launch.rows.map(row => row.id)).size !== 9 ||
      nanoBanana3Launch.rows.some(row => row.engineId !== 'nano-banana-3' || row.status !== 'unavailable' ||
        row.customerTotalCents !== undefined)) throw new Error('Nano Banana 3 public prices require an active customer tariff.');
  const klingPublicDiscovery = JSON.parse(await readFile(
    new URL('../../tests/fixtures/kling-v4-public-discovery-projections-2026-10-27.json', import.meta.url), 'utf8',
  )) as { rows: typeof rows };
  // Public discovery adds no price or Product offer while the pricing gate is closed.
  // Preserve the frozen baseline and reject any amount hidden in this additive matrix.
  if (!isDeepStrictEqual(klingPublicDiscovery.rows, [
    { id: 'json-ld:kling-v4:offer', surface: 'json-ld', engineId: 'kling-v4', status: 'unavailable' },
    { id: 'model-page:kling-v4:default', surface: 'model-page', engineId: 'kling-v4', status: 'unavailable' },
  ])) throw new Error('Invalid reviewed Kling4 public-discovery matrix.');
  const klingPricingDiscovery = JSON.parse(await readFile(
    new URL('../../tests/fixtures/kling-v4-pricing-discovery-projections-2026-10-29.json', import.meta.url), 'utf8',
  )) as { rows: typeof rows };
  // Publishing the pricing surface adds explicit unavailable offline rows.
  // Current approved quotes remain database-owned, never copied into this audit.
  const klingPricingIds = [
    ...['member', 'plus', 'pro'].map((tier) => `estimator:kling-v4:${tier}:default`),
    ...['10s-1080p', '10s-1080p-audio', '10s-720p', '4k-route', '5s-720p', '8s-1080p', 'entry-route']
      .map((preset) => `pricing-hub-video:kling-v4:${preset}`),
  ];
  if (!isDeepStrictEqual(klingPricingDiscovery.rows, klingPricingIds.map((id) => ({
    id, surface: id.startsWith('estimator:') ? 'estimator' : 'pricing-hub-video',
    engineId: 'kling-v4', status: 'unavailable',
  })))) throw new Error('Invalid reviewed Kling4 pricing-discovery matrix.');
  const audioChange = JSON.parse(await readFile(new URL('../../tests/fixtures/audio-pricing-change-2026-09-08.json', import.meta.url), 'utf8')) as { rows: Array<{ id: string; previousCents: number; totalCents: number }> };
  const audioChanges = new Map(audioChange.rows.map(row => [row.id, row]));
  if (audioChanges.size !== audioChange.rows.length || audioChanges.size !== 15) throw new Error('Invalid reviewed Audio pricing change matrix.');
  const audioSfxChange = JSON.parse(await readFile(new URL('../../tests/fixtures/audio-sfx-public-pricing-change-2026-12-14.json', import.meta.url), 'utf8')) as typeof audioChange;
  const audioSfxChanges = new Map(audioSfxChange.rows.map(row => [row.id, row]));
  const audioSfxIds = ['audio-cinematic', 'audio-cinematic-voice'].flatMap(pack =>
    [30, 60, 120].map(duration => `pricing-hub-audio:${pack}:${duration}`));
  if (audioSfxChanges.size !== audioSfxChange.rows.length || audioSfxChanges.size !== audioSfxIds.length
    || audioSfxIds.some(id => !audioSfxChanges.has(id))) {
    throw new Error('Invalid reviewed Audio SFX pricing change matrix.');
  }
  const appliedAudioSfxChanges = new Set<string>();
  const productOfferFix = JSON.parse(await readFile(new URL('../../tests/fixtures/product-schema-offer-fix-2026-09-10.json', import.meta.url), 'utf8')) as {
    rows: Array<{
      id: string;
      previousStatus: 'unavailable';
      status: 'exact';
      currency: string;
      customerTotalCents: number;
      unit: 'offer';
      quantity: 1;
      structuredDataAmount: string;
      compatibilityProfile: 'schema-current';
    }>;
  };
  const productOfferFixes = new Map(productOfferFix.rows.map(row => [row.id, row]));
  if (productOfferFixes.size !== productOfferFix.rows.length || productOfferFixes.size !== 2) {
    throw new Error('Invalid reviewed Product schema offer fix matrix.');
  }
  const appliedChanges = new Set<string>();
  const appliedProductOfferFixes = new Set<string>();
  const customerOfferRepair = JSON.parse(await readFile(new URL('../../tests/fixtures/product-schema-customer-price-fix-2026-09-21.json', import.meta.url), 'utf8')) as {
    rows: Array<{ id: string; previousCents: number; totalCents: number }>;
  };
  const customerOfferRepairs = new Map(customerOfferRepair.rows.map((row) => [row.id, row]));
  if (customerOfferRepairs.size !== 41 || customerOfferRepairs.size !== customerOfferRepair.rows.length) {
    throw new Error('Invalid reviewed Product customer-price repair matrix.');
  }
  const appliedCustomerOfferRepairs = new Set<string>();
  const h3Change = JSON.parse(await readFile(new URL('../../tests/fixtures/h3-capability-pricing-change-2026-09-22.json', import.meta.url), 'utf8')) as {
    rows: Array<{ previous: typeof rows[number]; current: typeof rows[number] }>;
  };
  const h3Changes = new Map(h3Change.rows.map((row) => [row.previous.id, row]));
  if (h3Changes.size !== 7 || h3Changes.size !== h3Change.rows.length || h3Change.rows.some((row) =>
    row.previous.id !== row.current.id || !['minimax-h3', 'minimax-h3-max'].includes(row.current.engineId)
  )) throw new Error('Invalid reviewed H3 capability pricing matrix.');
  const appliedH3Changes = new Set<string>();
  const characterTransition = JSON.parse(await readFile(new URL(
    '../../tests/fixtures/character-studio-public-pricing-transition-2026-11-05.json', import.meta.url,
  ), 'utf8')) as { rows: Array<{ previous: typeof rows[number]; current: typeof rows[number] }> };
  const characterChanges = new Map(characterTransition.rows.map((row) => [row.previous.id, row]));
  const characterIds = ['draft', 'final'].flatMap((stage) => ['standard', 'pro'].map(
    (quality) => `pricing-hub-tool:character-builder-${stage}:${quality}`,
  ));
  if (characterChanges.size !== 4 || characterTransition.rows.length !== 4 || characterIds.some(id => !characterChanges.has(id))
    || characterTransition.rows.some(({ previous, current }) => !isDeepStrictEqual(current, {
      id: previous.id, surface: 'pricing-hub-tool', engineId: previous.engineId, status: 'unavailable',
    }))) throw new Error('Invalid Character Studio static pricing transition.');
  const appliedCharacterChanges = new Set<string>();
  const omniChange = JSON.parse(await readFile(new URL('../../tests/fixtures/omni-1-2-public-pricing-change-2026-11-05.json', import.meta.url), 'utf8')) as {
    rows: Array<{ previous: typeof rows[number]; current: typeof rows[number] }>;
  };
  const omniChanges = new Map(omniChange.rows.map(row => [row.previous.id, row]));
  if (omniChanges.size !== 13 || omniChanges.size !== omniChange.rows.length || omniChange.rows.some(row =>
    row.previous.id !== row.current.id || row.current.engineId !== 'gemini-omni-flash'
  )) throw new Error('Invalid Omni 1.2 supplier-cost projection matrix.');
  const appliedOmniChanges = new Set<string>();
  const seedance4kChange = JSON.parse(await readFile(new URL('../../tests/fixtures/seedance-25-4k-public-pricing-change-2026-11-17.json', import.meta.url), 'utf8')) as {
    rows: Array<{ previous: typeof rows[number]; current: typeof rows[number] }>;
  };
  const seedance4kPrevious = { id: 'pricing-hub-video:seedance-2-5:4k-route', surface: 'pricing-hub-video', engineId: 'seedance-2-5', status: 'unavailable' };
  if (!isDeepStrictEqual(seedance4kChange.rows, [{ previous: seedance4kPrevious, current: {
    ...seedance4kPrevious, status: 'exact', currency: 'USD', customerTotalCents: 1828,
    unit: 'scenario', quantity: 1, displayedAmount: '$18.28', compatibilityProfile: 'standard',
  } }])) throw new Error('Invalid Seedance 2.5 4K ×2 projection change.');
  let appliedSeedance4kChange = false;
  const byId = new Map(fixture.rows.map((row) => [row.id, row]));
  const expected = fixture.rows.map((row) => {
    const standardId = row.id.replace(/:(plus|pro):/u, ':member:');
    const standard = byId.get(standardId);
    if (!standard) throw new Error(`Missing frozen standard scenario ${standardId}`);
    const audio = audioChanges.get(row.id);
    if (audio) {
      if (row.surface !== 'pricing-hub-audio' || row.customerTotalCents !== audio.previousCents) throw new Error(`Audio change does not match historical evidence: ${row.id}`);
      appliedChanges.add(row.id);
      const sfx = audioSfxChanges.get(row.id);
      if (sfx) {
        if (sfx.previousCents !== audio.totalCents) throw new Error(`Audio SFX change does not match the previous projection: ${row.id}`);
        appliedAudioSfxChanges.add(row.id);
      }
      const totalCents = sfx?.totalCents ?? audio.totalCents;
      return { ...standard, id: row.id, customerTotalCents: totalCents, displayedAmount: `$${(totalCents / 100).toFixed(2)}`, compatibilityProfile: 'audio-tripled-rounded' };
    }
    const productOffer = productOfferFixes.get(row.id);
    if (productOffer) {
      if (row.surface !== 'json-ld' || row.status !== productOffer.previousStatus) {
        throw new Error(`Product schema offer fix does not match historical evidence: ${row.id}`);
      }
      appliedProductOfferFixes.add(row.id);
      return {
        id: row.id,
        surface: row.surface,
        engineId: row.engineId,
        status: productOffer.status,
        currency: productOffer.currency,
        customerTotalCents: productOffer.customerTotalCents,
        unit: productOffer.unit,
        quantity: productOffer.quantity,
        structuredDataAmount: productOffer.structuredDataAmount,
        compatibilityProfile: productOffer.compatibilityProfile,
      };
    }
    return { ...standard, id: row.id };
  });
  if (appliedChanges.size !== audioChanges.size) throw new Error('Missing Audio pricing change scenario.');
  if (appliedAudioSfxChanges.size !== audioSfxChanges.size) throw new Error('Missing Audio SFX pricing change scenario.');
  if (appliedProductOfferFixes.size !== productOfferFixes.size) throw new Error('Missing Product schema offer fix scenario.');
  const historicalIds = new Set(expected.map((row) => row.id));
  const launchIds = new Set(launchAdditions.rows.map((row) => row.id));
  if (
    launchIds.size !== launchAdditions.rows.length ||
    launchAdditions.rows.length !== 18 ||
    launchAdditions.rows.some(
      (row) => historicalIds.has(row.id) || !row.engineId.startsWith('gpt-image-2-5-'),
    )
  ) {
    throw new Error('Invalid reviewed GPT Image 2.5 public pricing launch matrix.');
  }
  if (fluxMaxLaunch.rows.length !== 12 || new Set(fluxMaxLaunch.rows.map((row) => row.id)).size !== 12
    || fluxMaxLaunch.rows.some((row) => row.engineId !== 'flux-3-max' || historicalIds.has(row.id) || launchIds.has(row.id))) {
    throw new Error('Invalid reviewed FLUX.3 Max public pricing launch matrix.');
  }
  const priorLaunchIds = new Set([...historicalIds, ...launchIds, ...fluxMaxLaunch.rows.map(row => row.id)]);
  if (nano21Launch.rows.length !== 9 || new Set(nano21Launch.rows.map(row => row.id)).size !== 9
    || nano21Launch.rows.some(row => row.engineId !== 'nano-banana-2-1' || priorLaunchIds.has(row.id)
      || (row.id.endsWith(':quantity-4') ? row.status !== 'unavailable'
        : row.status !== 'exact' || row.customerTotalCents !== (row.id.endsWith(':high') ? 23 : 7)))) {
    throw new Error('Invalid reviewed Nano21 fixed customer-price launch matrix.');
  }
  // Approved archive sunsets: remove purchasable surfaces and invalidate Product offers.
  // Keep the pre-archive fixtures intact as historical pricing evidence.
  const expectedWithLaunch = [...expected, ...launchAdditions.rows, ...fluxMaxLaunch.rows, ...nano21Launch.rows, ...seedreamLaunch.rows, ...seedanceFlash.rows, ...released26, ...happyWanLaunch.rows, ...magiLaunch.rows, ...klingV45Launch.rows, ...nanoBanana3Launch.rows, ...novemberImageAdmission.rows, ...novemberMarketing.rows, ...klingPublicDiscovery.rows, ...klingPricingDiscovery.rows, ...klingImageLaunch.rows].map((row) => {
    const repair = customerOfferRepairs.get(row.id);
    if (!repair) return row;
    if (row.surface !== 'json-ld' || row.status !== 'exact' || row.customerTotalCents !== repair.previousCents) {
      throw new Error(`Product customer-price repair does not match historical evidence: ${row.id}`);
    }
    appliedCustomerOfferRepairs.add(row.id);
    return { ...row, customerTotalCents: repair.totalCents, structuredDataAmount: (repair.totalCents / 100).toFixed(2) };
  }).filter((row) => !(['sora-2', 'sora-2-pro', 'seedance-1-5-pro', 'pika-text-to-video'].includes(row.engineId)
    && ['estimator', 'pricing-hub-video', 'workspace-preflight'].includes(row.surface)))
    .map((row) => ['sora-2', 'sora-2-pro', 'seedance-1-5-pro', 'pika-text-to-video'].includes(row.engineId) && row.surface === 'json-ld'
      ? { id: row.id, surface: row.surface, engineId: row.engineId, status: 'unavailable' as const }
      : row)
    .map((row) => {
      const change = h3Changes.get(row.id);
      if (!change) return row;
      if (!isDeepStrictEqual(row, change.previous)) throw new Error(`H3 change does not match historical evidence: ${row.id}`);
      appliedH3Changes.add(row.id);
      return change.current;
    })
    .map((row) => {
      // Seedream Pro's high sample now selects its supported 2K tier. The frozen row quoted an unsupported 4K choice.
      if (row.id !== 'pricing-hub-image:seedream-5-0-pro:high') return row;
      if (row.customerTotalCents !== 32 || row.displayedAmount !== '$0.32') {
        throw new Error(`Unexpected historical Seedream Pro high sample: ${row.id}`);
      }
      return { ...row, customerTotalCents: 16, displayedAmount: '$0.16' };
    })
    .map((row) => {
      const change = characterChanges.get(row.id);
      if (!change) return row;
      if (!isDeepStrictEqual(row, change.previous)) throw new Error(`Character transition does not match historical evidence: ${row.id}`);
      appliedCharacterChanges.add(row.id);
      return change.current;
    })
    .map(row => {
      const change = omniChanges.get(row.id);
      if (!change) return row;
      if (!isDeepStrictEqual(row, change.previous)) throw new Error(`Omni 1.2 change does not match historical evidence: ${row.id}`);
      appliedOmniChanges.add(row.id);
      return change.current;
    })
    .map(row => {
      const change = seedance4kChange.rows[0];
      if (row.id !== change.previous.id) return row;
      if (!isDeepStrictEqual(row, change.previous)) throw new Error('Seedance 4K change does not match historical evidence.');
      appliedSeedance4kChange = true;
      return change.current;
    })
    .sort((left, right) => left.id.localeCompare(right.id));
  if (!appliedSeedance4kChange) throw new Error('Missing Seedance 4K projection scenario.');
  if (appliedOmniChanges.size !== omniChanges.size) throw new Error('Missing Omni 1.2 supplier-cost projection scenario.');
  if (appliedCharacterChanges.size !== characterChanges.size) throw new Error('Missing Character Studio pricing transition scenario.');
  if (appliedH3Changes.size !== h3Changes.size) throw new Error('Missing H3 capability pricing scenario.');
  if (appliedCustomerOfferRepairs.size !== customerOfferRepairs.size) throw new Error('Missing Product customer-price repair scenario.');
  if (!isDeepStrictEqual(rows, expectedWithLaunch)) {
    const expectedById = new Map(expectedWithLaunch.map((row) => [row.id, row]));
    const changed = rows.filter((row) => !isDeepStrictEqual(row, expectedById.get(row.id))).map((row) => row.id);
    const actualIds = new Set(rows.map((row) => row.id));
    const missing = expectedWithLaunch.filter((row) => !actualIds.has(row.id)).map((row) => row.id);
    console.error('[pricing-public-baseline] unexpected drift from standard pricing policy', JSON.stringify({ changed, missing, details: rows.filter((row) => changed.includes(row.id)).map((row) => ({ actual: row, expected: expectedById.get(row.id) })) }, null, 2));
    process.exitCode = 1;
    return;
  }
  console.log(`[pricing-public-baseline] current (${rows.length} rows)`);
}

void main().catch((error: unknown) => {
  console.error(
    '[pricing-public-baseline] failed',
    error instanceof Error ? `${error.name}: ${error.message}` : String(error)
  );
  process.exitCode = 1;
});
