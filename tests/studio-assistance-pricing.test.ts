import assert from 'node:assert/strict';
import test from 'node:test';

test('assistance tariff aggregates subcent calls before customer rounding and never invents missing usage', async () => {
  const pricing = await import('../frontend/server/pricing/quote-studio-assistance').catch(() => null);
  assert.ok(pricing, 'Studio requires a canonical assistance quote owner');
  assert.equal(pricing.quoteStudioAssistance(100_000).customerTotalCents, 1);
  assert.equal(pricing.quoteStudioAssistance(200_000).customerTotalCents, 1);
  assert.equal(pricing.quoteStudioAssistance(5_000_000).customerTotalCents, 1);
  assert.equal(pricing.quoteStudioAssistance(50_000_000).customerTotalCents, 10);
  assert.equal(pricing.quoteStudioAssistance(5_000_000,'studio-sol-usd-2026-10-03-v1').customerTotalCents,2,'Historical settlements retain the original tariff');
  const facts = await import('../frontend/src/server/studio/assistance-provider-facts');
  const actual = facts.readStudioUsage({input_tokens: 1000,input_tokens_details: {cached_tokens: 200},output_tokens: 100,output_tokens_details: {reasoning_tokens: 50}},'gpt-6.1-sol','default');
  assert.deepEqual(actual, {inputTokens: 1000,cachedTokens: 200,cacheWriteTokens: null,outputTokens: 100,reasoningTokens: 50,providerMinNanoUsd: 2_620_000,providerMaxNanoUsd: 3_020_000,tariffBasisNanoUsd: 3_020_000});
  assert.equal(facts.readStudioUsage(null,'gpt-6.1-sol','default'),null);
  assert.equal(facts.readStudioUsage({input_tokens: 1,output_tokens: 1,input_tokens_details: {cached_tokens: 2}},'gpt-6.1-sol','default'),null);
  assert.equal(facts.readStudioUsage({input_tokens: 1,output_tokens: 1,input_tokens_details: {cached_tokens: 0}},'gpt-6.1-sol','priority'),null);
});

test('Astra reserves unknown cache writes conservatively and only passes documented usage through at cost',async()=>{
  const {MILO_ASTRA,MILO_ASTRA_STANDARD,MILO_ASTRA_MAX}=await import('../frontend/src/lib/studio/assistance-contract');
  const {readStudioUsage}=await import('../frontend/src/server/studio/assistance-provider-facts');
  const {quoteStudioAssistance}=await import('../frontend/server/pricing/quote-studio-assistance');
  const usage={input_tokens:1000,input_tokens_details:{cached_tokens:200},output_tokens:100,output_tokens_details:{reasoning_tokens:50}};
  const missing=readStudioUsage(usage,MILO_ASTRA,'default');
  assert.equal(missing?.providerMinNanoUsd,10_480_000);
  assert.equal(missing?.providerMaxNanoUsd,12_080_000);
  assert.equal(missing?.tariffBasisNanoUsd,10_480_000);
  const known=readStudioUsage({...usage,input_tokens_details:{cached_tokens:200,cache_write_tokens:300}},MILO_ASTRA,'standard');
  assert.equal(known?.providerMaxNanoUsd,11_080_000);
  assert.equal(known?.tariffBasisNanoUsd,11_080_000);
  assert.equal(readStudioUsage(usage,MILO_ASTRA,'priority'),null);
  assert.equal(readStudioUsage(usage,'unknown-version','standard'),null);
  assert.equal(readStudioUsage({...usage,input_tokens:272001},MILO_ASTRA,'standard'),null);
  for (const {version} of [MILO_ASTRA_STANDARD,MILO_ASTRA_MAX]) {
    assert.equal(quoteStudioAssistance(9_999_999,version).customerTotalCents,0);
    assert.equal(quoteStudioAssistance(19_999_000,version).customerTotalCents,1);
    assert.equal(quoteStudioAssistance(20_000_000,version).customerTotalCents,2);
  }
});

test('Astra matches short cache writes on a calibrated tool request and rejects unpriced or inconsistent details',async()=>{
  const {readStudioUsage}=await import('../frontend/src/server/studio/assistance-provider-facts');
  const read=(ttl:unknown,total=10984)=>readStudioUsage({
    input_tokens:10874,input_tokens_details:{cached_tokens:0,cache_write_tokens:9040,cache_write_tokens_details:ttl},
    output_tokens:110,total_tokens:total,
  },'gpt-6.3-astra','default');
  const short={ttl_30m_tokens:9040,ttl_12h_tokens:0};
  assert.equal(read(short)?.providerMaxNanoUsd,109_472_000);
  assert.equal(read(short)?.tariffBasisNanoUsd,109_472_000);
  assert.equal(read({...short,ttl_30m_tokens:9039,ttl_12h_tokens:1}),null);
  assert.equal(read({...short,ttl_30m_tokens:0}),null);
  assert.equal(read({...short,ttl_other_tokens:100}),null);
  assert.equal(read(null),null);
  assert.equal(read(short,10000),null);
});

test('billing remains disabled until reviewed activation and unsupported regional endpoints cannot use global rates',async()=>{
 const {studioAssistancePolicy}=await import('../frontend/src/server/studio/assistance-policy');
 assert.equal(studioAssistancePolicy({}).enabled,false);
 assert.equal(studioAssistancePolicy({NODE_ENV:'production',STUDIO_ASSISTANCE_ENABLED:'true'}).enabled,false);
 const approved={NODE_ENV:'production',STUDIO_ASSISTANCE_ENABLED:'true',STUDIO_ASSISTANCE_APPROVED_POLICY:'studio-beta-2026-10-03-v1'};
 assert.equal(studioAssistancePolicy(approved).enabled,true,'The previous production approval preserves legacy assistance');
 assert.equal(studioAssistancePolicy(approved).credits,false,'The previous production approval cannot activate packs');
 assert.equal(studioAssistancePolicy({...approved,STUDIO_ASSISTANCE_APPROVED_POLICY:'studio-credits-2026-10-05-v2'}).enabled,true);
 assert.equal(studioAssistancePolicy({...approved,OPENAI_BASE_URL:'https://eu.api.openai.com/v1'}).enabled,false);
});
