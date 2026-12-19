import {studioStarters,studioStarterId} from '../frontend/lib/studio/studio-starters';
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { isStudioCreditEntry, resolveStudioMarketingStarter, studioMarketingStarterMessage } from '../frontend/app/(core)/(workspace)/app/studio/_lib/studio-project-marketing-entry.ts';
import { getStudioMarketingCopy } from '../frontend/app/(localized)/[locale]/(marketing)/studio/_lib/studio-marketing-copy';

test('marketing starter query maps only public guided starters', () => {
  assert.equal(resolveStudioMarketingStarter('product-ad'), 'product-ad');
  assert.equal(resolveStudioMarketingStarter('storyboard-to-video'), 'storyboard-to-video');
  assert.equal(resolveStudioMarketingStarter('cinematic-scene'), 'cinematic-scene');
  assert.equal(resolveStudioMarketingStarter('character-dialogue'), null);
  assert.equal(resolveStudioMarketingStarter(['product-ad']), null);
  assert.equal(resolveStudioMarketingStarter('../admin'), null);
});

test('the product-clip entry is an editable localized brief matching the public example', () => {
  const prices = { en: /exact quote/, fr: /devis exact/, es: /precio exacto/ };
  const approvals = { en: /until I approve/, fr: /sans mon accord/, es: /hasta que lo apruebe/ };
  const messages = new Set<string>();
  for (const locale of ['en', 'fr', 'es'] as const) {
    const message = studioMarketingStarterMessage('product-ad', locale);
    assert.equal(message, getStudioMarketingCopy(locale).brief.body);
    assert.match(message, prices[locale]);
    assert.match(message, approvals[locale]);
    assert.match(message, /clip/);
    messages.add(message);
  }
  assert.equal(messages.size, 3);
  assert.equal(studioMarketingStarterMessage('untrusted', 'es'), '');
  for (const starter of ['storyboard-to-video', 'cinematic-scene']) {
    assert.notEqual(studioMarketingStarterMessage(starter, 'es'), studioMarketingStarterMessage(starter, 'en'));
  }
});

test('Studio draft initialization retains the selected application language before UI fallback', () => {
  const source = readFileSync('frontend/app/(core)/(workspace)/app/studio/conversation/[projectId]/StudioImageConversation.client.tsx', 'utf8');
  assert.match(source, /studioMarketingStarterMessage\(starter,\s*appLocale\)/);
  assert.match(source, /buildExampleRequest\(example,appLocale,'studio'\)/);
  assert.doesNotMatch(source, /studioMarketingStarterMessage\(starter,\s*locale\)/);
});

test('only allowlisted Studio ideas become localized editable drafts',()=>{
  for (const locale of ['en','fr','es'] as const) {
    const ideas=studioStarters(locale);
    assert.equal(ideas.length,15);
    assert.equal(resolveStudioMarketingStarter('idea-edit'),'idea-edit');
    const edit = studioMarketingStarterMessage('idea-edit',locale);
    assert.match(edit,/several shots|plusieurs plans|varias tomas/);
    assert.notEqual(edit,studioMarketingStarterMessage('idea-modify',locale));
    assert.deepEqual(ideas.slice(0,6).map(card=>card.id), ['animate','ugc','modify','youtube','site','music']);
    assert.ok(ideas.some(card=>card.id==='series'));
    assert.notEqual(studioMarketingStarterMessage('idea-music',locale),studioMarketingStarterMessage('idea-sound',locale));
    assert.equal(new Set(ideas.map(card=>card.id)).size,ideas.length);
    for(const card of ideas) {
      const starter=studioStarterId(card.id);
      assert.equal(resolveStudioMarketingStarter(starter),starter);
      assert.equal(studioMarketingStarterMessage(starter,locale),card.draft);
      assert.ok(card.draft.trim().length>20);
      if(locale!=='en')assert.notEqual(card.draft,studioMarketingStarterMessage(starter,'en'));
    }
  }
  for(const key of ['idea-unknown','idea-image#foo',['idea-image'],'idea-https://example.test',{id:'idea-video'},null]) {
    assert.equal(resolveStudioMarketingStarter(key),null);
    assert.equal(studioMarketingStarterMessage(key,'en'),'');
  }
});

test('only an unambiguous credit link requires an account, preserving visitor and draft entry',()=>{
  assert.equal(isStudioCreditEntry({panel:'credits'}),true);
  for (const query of [{},{panel:'other'},{panel:['credits','credits']},
    {panel:'credits',starter:'idea-board'},{panel:'credits',example:'demo'},
    {panel:'credits',continueDraft:'pending'},{panel:'credits',starter:''}]) {
    assert.equal(isStudioCreditEntry(query),false);
  }
});
