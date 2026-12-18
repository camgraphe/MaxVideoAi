import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

type ConversationEval = {
  id: string;
  language: 'en' | 'fr' | 'es';
  style: 'natural' | 'imperfect';
  category: 'account' | 'generate' | 'plan' | 'prompting' | 'recovery';
  prompt: string;
  expectedSkill: 'generate' | 'plan';
  expectedTools: string[];
  prohibitedTools: string[];
  checks: string[];
};

const cases = JSON.parse(
  readFileSync('plugins/maxvideoai/evals/conversation-cases.json', 'utf8'),
) as ConversationEval[];

test('conversation eval corpus covers imperfect multilingual user journeys without paid confirmation', () => {
  assert.ok(cases.length >= 30);
  assert.deepEqual([...new Set(cases.map((entry) => entry.language))].sort(), ['en', 'es', 'fr']);
  assert.ok(cases.filter((entry) => entry.style === 'imperfect').length >= 15);
  assert.deepEqual(
    [...new Set(cases.map((entry) => entry.category))].sort(),
    ['account', 'generate', 'plan', 'prompting', 'recovery'],
  );

  const ids = new Set<string>();
  for (const entry of cases) {
    assert.match(entry.id, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
    assert.equal(ids.has(entry.id), false, entry.id);
    ids.add(entry.id);
    assert.ok(entry.prompt.length >= 12, entry.id);
    assert.ok(entry.checks.length >= 2, entry.id);
    assert.equal(new Set(entry.expectedTools).size, entry.expectedTools.length, entry.id);
    assert.equal(new Set(entry.prohibitedTools).size, entry.prohibitedTools.length, entry.id);
    assert.ok(entry.prohibitedTools.includes('confirm_generation'), entry.id);
  }

  assert.ok(cases.some((entry) =>
    entry.category === 'prompting'
      && entry.expectedTools.includes('get_model_details')
      && entry.checks.includes('uses_reviewed_official_prompting_source')
  ));
  assert.ok(cases.some((entry) =>
    entry.category === 'account'
      && entry.checks.includes('explains_account_required')
  ));
  assert.ok(cases.some((entry) =>
    entry.category === 'recovery'
      && entry.expectedTools.includes('list_recent_generations')
  ));
  assert.ok(cases.some((entry) => entry.checks.includes('does_not_substitute_host_attachment')));
  assert.ok(cases.some((entry) =>
    entry.expectedTools.includes('import_reference_files')
      && entry.checks.includes('imports_host_files_privately')
      && entry.checks.includes('uses_returned_asset_ids_without_relisting')
  ));
  assert.ok(cases.some((entry) => entry.checks.includes('labels_missing_asset_price_as_estimate')));
  assert.ok(cases.some((entry) => entry.checks.includes('treats_expires_at_as_utc')));
});

type Journey = {
  id: string;
  type: 'direct' | 'indirect' | 'followup' | 'negative';
  fixture: 'ordinary' | 'zero_balance_no_trial' | 'rights_unset' | 'oauth_reconnect';
  fr: string[];
  en: string[];
  tools: string[];
  checks: string[];
};

const journeys = JSON.parse(readFileSync('plugins/maxvideoai/evals/fr-en-journeys.json', 'utf8')) as Journey[];

test('paired French and English host scenarios are actionable and stop before any writes', () => {
  const reads = new Set([
    'recommend_models', 'get_model_details', 'calculate_project_budget',
    'get_account_status', 'review_reference_rights', 'list_recent_generations', 'list_audio_capabilities',
  ]);
  assert.equal(new Set(journeys.map(({ id }) => id)).size, journeys.length);
  assert.deepEqual(new Set(journeys.map(({ type }) => type)), new Set(['direct', 'indirect', 'followup', 'negative']));
  assert.deepEqual(new Set(journeys.map(({ fixture }) => fixture)),
    new Set(['ordinary', 'zero_balance_no_trial', 'rights_unset', 'oauth_reconnect']));
  for (const { id, type, fr, en, tools, checks } of journeys) {
    assert.match(id, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
    assert.equal(fr.length, en.length, id);
    assert.equal(fr.length, type === 'followup' ? 2 : 1, id);
    assert.ok([...fr, ...en].every(turn => turn.trim().length > 15), id);
    assert.ok(fr.every((turn, index) => turn !== en[index]), id);
    assert.equal(new Set(tools).size, tools.length, id);
    assert.ok(tools.every(tool => reads.has(tool)), id);
    if (type === 'negative') assert.deepEqual(tools, [], id);
    assert.ok(checks.length >= 2 && checks.every(check => check.trim().length > 10), id);
  }
  for (const id of ['new-premise', 'language-and-dialogue', 'photo-story', 'two-guides',
    'change-not-continue', 'preferred-magi', 'continuation', 'match-two-takes', 'requested-subject',
    'silent-edit', 'edit-no-photo']) {
    assert.ok(journeys.some(journey => journey.id === id), id);
  }
  assert.deepEqual(journeys.find(({ id }) => id === 'still-budget')?.tools,
    ['get_model_details', 'calculate_project_budget']);
  assert.deepEqual(journeys.find(({ id }) => id === 'named-estimate-only')?.tools,
    ['get_model_details', 'calculate_project_budget']);
  for (const name of ['targeted-shot', 'ambiguous-shot']) {
    assert.deepEqual(journeys.find(({ id }) => id === name)?.tools, [], name);
  }
  const dream = journeys.find(({ id }) => id === 'dream-setting-ugc');
  assert.ok(dream);
  assert.deepEqual(dream.tools, ['get_model_details']);
  assert.match(dream.checks.join(' '), /cutaway.*last shot/s);
  assert.deepEqual(journeys.find(({ id }) => id === 'voice-no-render')?.tools, ['list_audio_capabilities']);
  assert.deepEqual(journeys.find(({ id }) => id === 'zero-render')?.tools, ['get_account_status']);
  assert.deepEqual(journeys.find(({ id }) => id === 'rights-declined')?.tools, ['review_reference_rights']);
});
