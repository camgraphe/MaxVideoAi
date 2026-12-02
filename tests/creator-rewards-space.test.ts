import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { Simulate } from 'react-dom/test-utils';
import { JSDOM } from 'jsdom';
import { CREATOR_CREDIT_MODELS } from '../frontend/lib/creator-credit-engines';
import { CREATOR_REWARD_POLICY, type CreatorDashboard } from '../frontend/lib/creator-rewards-contract';

test('creator can submit just a link, inspect measured views and request a new reading in one click', async (t) => {
  const now = new Date().toISOString();
  const data: CreatorDashboard = {
    member: {
      userId: 'owner',
      policyVersion: CREATOR_REWARD_POLICY.version,
      policy: CREATOR_REWARD_POLICY,
      issuedCents: 0,
      verifiedHandles: [],
      joinedAt: now,
      admittedAt: now,
      trackingPath: '/r/fixture',
      clicks: 0,
      monthlyUsage: { used: 3, limit: 3, resetsAt: now },
    },
    lots: [],
    claims: [
      {
        id: 'one',
        userId: 'owner',
        platform: 'youtube',
        postUrl: 'https://youtu.be/Acb123ABCdE',
        originalClaimId: null,
        workId: 'one',
        proofNote: '',
        awardedCents: 0,
        monthlyLimitReached: true,
        status: 'approved',
        submittedAt: now,
        recheckNote: null,
        recheckAt: null,
        evidence: {
          status: 'manual',
          source: 'manual',
          checkedAt: now,
          title: null,
          author: null,
          text: null,
          views: null,
          publishedAt: null,
          brandMention: false,
          brandLink: false,
          creatorLink: false,
        },
        automation: {
          status: 'verified',
          reason: 'private-provider-reason',
          checkedAt: now,
          nextCheckAt: null,
        },
        history: [
          {
            status: 'approved',
            at: now,
            source: 'youtube-analytics',
            note: 'private-review',
            organicEvidence: 'private-source',
            creatorNote: null,
            author: 'fixture',
            verifiedViews: null,
            organicViews: 2300,
            disclosureVerified: true,
            linkVerified: true,
          },
        ],
      },
    ],
  };
  let respondToRecheck = () => { data.claims[0].recheckAt = now; };
  const calls: unknown[] = [];
  const youtubeCalls: unknown[] = [];
  const dom = new JSDOM('<div id="root"></div>', {
    url: 'https://maxvideoai.example/fr/createurs?vue=relier',
    pretendToBeVisual: true,
  });
  const saved = new Map<string, PropertyDescriptor | undefined>();
  for (const [key, value] of Object.entries({
    React,
    window: dom.window,
    self: dom.window,
    document: dom.window.document,
    navigator: dom.window.navigator,
    HTMLElement: dom.window.HTMLElement,
    IS_REACT_ACT_ENVIRONMENT: true,
    fetch: async (url: string, init: RequestInit) => {
      if (url.endsWith('/youtube')) {
        if (init.body) youtubeCalls.push(JSON.parse(String(init.body)));
        return Response.json({
          available: true,
          channel: youtubeCalls.length ? null : { id: 'ch-1', title: 'Chaîne de test' },
        });
      }
      assert.equal(url, '/api/creator-rewards');
      if (init.body) {
        const action = JSON.parse(String(init.body));
        calls.push(action);
        if (action.action === 'requestRecheck') respondToRecheck();
      }
      return Response.json(data);
    },
  })) {
    saved.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
  }
  const require = createRequire(import.meta.url);
  const css = require.extensions['.css'];
  require.extensions['.css'] = (module) => {
    module.exports = {};
  };
  const root = createRoot(dom.window.document.getElementById('root')!);
  t.after(async () => {
    await act(async () => root.unmount());
    if (css) require.extensions['.css'] = css;
    else delete require.extensions['.css'];
    for (const [key, descriptor] of saved) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else Reflect.deleteProperty(globalThis, key);
    }
    dom.window.close();
  });
  const { CreatorSpace } = await import(
    '../frontend/app/(localized)/[locale]/(marketing)/createurs/_components/CreatorSpace.client'
  );
  await act(async () => root.render(React.createElement(CreatorSpace, { submit: true })));
  const doc = dom.window.document;
  const wallet = [...doc.querySelectorAll('h2')].find((item) => item.textContent === 'Mes crédits créateurs')!.closest('section')!;
  assert.deepEqual(
    [...wallet.querySelectorAll('dl > div')].map((row) => [row.querySelector('dt')?.textContent, row.querySelector('dd')?.textContent]),
    CREATOR_CREDIT_MODELS.map(({ label, resolutions }) => [label, resolutions.join(' · ')]),
  );
  const creatorLink = wallet.querySelector('a[href="/app?creator=1"]');
  if (CREATOR_CREDIT_MODELS.length > 0) {
    assert.equal(creatorLink, null, 'a zero balance does not offer creator generation');
    assert.match(wallet.textContent!, /uniquement ces crédits/);
  } else {
    assert.equal(creatorLink, null);
    assert.match(wallet.textContent!, /momentanément suspendue/);
  }
  const form = doc.querySelector('form')!;
  assert.equal(form.querySelectorAll('[required]').length, 1);
  const url = form.querySelector('input[type="url"]') as HTMLInputElement;
  assert.ok(url.required);
  assert.equal(form.querySelector('details')?.open, false);
  assert.equal(form.querySelector('textarea')?.required, false);
  assert.match(doc.body.textContent!, /Compteur indisponible/);
  assert.match(doc.body.textContent!, /Au moins 2\s300/);
  assert.match(doc.body.textContent!, /3 sur 3/);
  assert.match(doc.body.textContent!, /Quota atteint pour le mois de ce dépôt/);
  assert.doesNotMatch(doc.body.textContent!, /private-review|private-source|private-provider-reason/);
  const editUrl = async (value: string) => {
    await act(async () => {
      url.value = value;
      Simulate.change(url);
    });
    return doc.getElementById('creator-network-hint')!.textContent!;
  };
  assert.match(await editUrl('https://youtube.com/watch?v=short'), /lien direct/);
  assert.match(await editUrl('https://youtube.com.attacker.invalid/shorts/Acb123ABCdE'), /lien direct/);
  assert.match(await editUrl('https://youtu.be/Acb123ABCdE'), /YouTube.*éligible au pilote/);
  assert.match(await editUrl('https://vm.tiktok.com/abcd1234/'), /TikTok.*éligible au pilote/);
  assert.match(await editUrl('https://x.com/example/status/120001'), /X.*pour la galerie/);
  const postUrl = 'https://www.instagram.com/reel/OnlyLink/';
  assert.match(await editUrl(postUrl), /Instagram.*éligible au pilote/);
  data.lots.push({
    claimId: 'reward',
    kind: 'welcome',
    postId: null,
    amountCents: 300,
    remainingCents: 300,
    expiresAt: now,
    grantedAt: now,
  });
  data.lots.push({ ...data.lots[0], kind: 'bonus', claimId: 'reward-two', amountCents: 500, remainingCents: 200 });
  await act(async () => {
    dom.window.dispatchEvent(new dom.window.Event('focus'));
  });
  assert.match(wallet.textContent!, /Échéance de 5,00\s*\$US/);
  if (CREATOR_CREDIT_MODELS.length) assert.match(wallet.querySelector('a[href="/app?creator=1"]')?.textContent ?? '', /Utiliser mes crédits/);
  assert.equal(wallet.querySelector('time')?.dateTime, now);
  assert.equal(url.value, postUrl, 'refreshing the balance keeps the URL being edited');
  await act(async () => Simulate.submit(form));
  assert.deepEqual(calls, [{ action: 'submit', postUrl }]);
  assert.equal(url.value, '');
  assert.match(doc.querySelector('[role="status"]')!.textContent!, /Lien enregistré/);
  assert.ok(doc.querySelector('a[href="#mes-depots"]'));
  const button = (label: string) =>
    [...doc.querySelectorAll('button')].find((item) => (item.getAttribute('aria-label') || item.textContent?.trim()) === label)!;
  assert.equal(button('Vérifier mon bonus'), undefined, 'an unfunded post over the quota offers only a views check');
  assert.ok(button('Actualiser mes vues'));
  data.claims[0].monthlyLimitReached = false;
  data.claims[0].awardedCents = 200;
  data.claims.push({ ...data.claims[0], id: 'repost', originalClaimId: 'one', platform: 'instagram', awardedCents: 550 });
  data.lots[1].postId = 'repost';
  await act(async () => button('Actualiser').click());
  const record = doc.getElementById('publication-one')!.closest('article')!;
  assert.match(record.textContent!, /Prochain palier · 10\s000 vues organiques/);
  assert.match(record.textContent!, /2,00\s*\$US de crédits supplémentaires/);
  assert.equal(record.querySelector('details')?.open, false);
  assert.equal(button('Vérifier mon bonus').closest('details'), null, 'the claim action remains available outside the collapsed details');
  await act(async () => button('Vérifier mon bonus').click());
  assert.deepEqual(calls[1], { action: 'requestRecheck', claimId: 'one' });
  assert.match(doc.body.textContent!, /Ta demande de vérification a été enregistrée/);
  assert.match(record.textContent!, /Vérification demandée/);
  assert.doesNotMatch(record.textContent!, /Vérifier mon bonus/);
  data.claims[0].recheckAt = null;
  data.claims[0].history.unshift({ ...data.claims[0].history[0], creatorNote: '', organicViews: 2400 });
  await act(async () => button('Actualiser').click());
  assert.match(record.textContent!, /Dernière demande vérifiée/);
  assert.match(record.textContent!, /Aucun nouveau palier confirmé sur ce post/);
  respondToRecheck = () => {
    data.claims[0].history.unshift({ ...data.claims[0].history[0], organicViews: 12500 });
    data.claims[0].awardedCents += 200;
    data.lots.push({ ...data.lots[1], claimId: 'reward-three', postId: 'one', amountCents: 200 });
  };
  await act(async () => button('Vérifier mon bonus').click());
  assert.match(doc.body.textContent!, /Ton portefeuille a reçu 2\s*\$ de bonus/);
  assert.match(record.textContent!, /Cette création a déjà reçu 7,00\s*\$US de bonus/);
  assert.doesNotMatch(record.textContent!, /Aucun nouveau palier/);
  assert.match(record.textContent!, /Prochain palier · 50\s000/);
  respondToRecheck = () => { data.claims[0].history.unshift({ ...data.claims[0].history[0] }); };
  await act(async () => button('Vérifier mon bonus').click());
  assert.match(doc.body.textContent!, /Aucun crédit supplémentaire attribué/);
  assert.match(record.textContent!, /Aucun nouveau palier confirmé sur ce post/);
  data.claims.pop();
  data.claims[0].history.splice(1);
  assert.match(doc.body.textContent!, /Chaîne de test/);
  await act(async () => button('Déconnecter la chaîne').click());
  assert.deepEqual(youtubeCalls, [{ action: 'disconnect' }]);
  assert.ok(button('Connecter ma chaîne YouTube'));
  data.claims[0].history[0].verifiedViews = 0;
  data.claims[0].history[0].organicViews = null;
  await act(async () => button('Actualiser').click());
  const publicCount = [...doc.querySelectorAll('dt')].find((item) => item.textContent === 'Vues publiques')!;
  assert.equal(publicCount.nextElementSibling?.querySelector('strong')?.textContent, '0');
  assert.match(doc.body.textContent!, /Non établies/);
  data.claims.push({ ...data.claims[0], id: 'two', status: 'submitted', history: [] });
  await act(async () => button('Actualiser').click());
  const history = doc.getElementById('mes-depots')!;
  assert.equal(history.querySelectorAll('details').length, 2);
  await act(async () => button('En vérification').click());
  assert.equal(button('En vérification').getAttribute('aria-pressed'), 'true');
  assert.equal(history.querySelectorAll('details').length, 1);
  assert.match(history.querySelector('article header')!.textContent!, /En vérification/);
  assert.equal(history.querySelector('details')?.open, true);
  await act(async () => button('Toutes').click());
  assert.equal(history.querySelectorAll('details').length, 2);
  data.member!.issuedCents = data.member!.policy!.lifetimeCents;
  await act(async () => button('Actualiser').click());
  assert.equal(button('Vérifier mon bonus'), undefined, 'the next bonus must fit the remaining personal allowance');
  assert.ok(button('Actualiser mes vues'));
  data.member!.issuedCents = 0;
  data.member!.admittedAt = null;
  await act(async () => button('Actualiser').click());
  assert.match(doc.body.textContent!, /Candidature en cours/);
  assert.equal(button('Vérifier mon bonus'), undefined, 'a pending member can only refresh the views');
  assert.match(doc.body.textContent!, /L’équipe étudie ta candidature/);
  data.member = null;
  data.claims = [];
  data.lots = [];
  await act(async () => button('Actualiser').click());
  assert.ok(button('Demander une place'));
  assert.ok(history.querySelector('a[href="#creator-post-url"]'));
});
