import assert from 'node:assert/strict';
import test from 'node:test';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { JSDOM } from 'jsdom';
import { SWRConfig } from 'swr';
import { WorkspaceCreatorBalance } from '../frontend/app/(core)/(workspace)/app/_components/WorkspaceCreatorBalance';

test('Creator balance follows the authenticated account, debits and locale, and never shows paid funds', async () => {
  const dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost/app?creator=1', pretendToBeVisual: true });
  const pending: Array<{ authorization: string | null; reply: (response: Response) => void }> = [];
  const globals = {
    window: dom.window, document: dom.window.document, navigator: dom.window.navigator, React, IS_REACT_ACT_ENVIRONMENT: true,
    fetch: (url: string, init: RequestInit) => {
      assert.equal(url, '/api/wallet');
      assert.equal(init.cache, 'no-store');
      return new Promise<Response>(reply => pending.push({ authorization: new Headers(init.headers).get('authorization'), reply }));
    },
  };
  const saved = new Map(Object.keys(globals).map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  for (const [key, value] of Object.entries(globals)) Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
  const container = dom.window.document.getElementById('root')!;
  const root = createRoot(container);
  const config = { provider: () => new Map(), shouldRetryOnError: false, dedupingInterval: 0 };
  const render = async (props: React.ComponentProps<typeof WorkspaceCreatorBalance>) => {
    await act(async () => root.render(React.createElement(SWRConfig, { value: config }, React.createElement(WorkspaceCreatorBalance, props))));
  };
  const send = async (index: number, wallet: object) => {
    await act(async () => pending[index].reply(Response.json(wallet)));
  };
  try {
    await render({ authStatus: 'loggedOut', locale: 'fr' });
    assert.match(container.textContent!, /Connectez-vous/);
    await render({ authStatus: 'unknown', locale: 'fr' });
    assert.match(container.textContent!, /Chargement/);
    assert.equal(pending.length, 0);

    const creator = { authStatus: 'authed', accountId: 'owner-a', accessToken: 'token-a', locale: 'fr' } as const;
    await render(creator);
    assert.equal(pending[0].authorization, 'Bearer token-a');
    await send(0, { balance: 99, creatorBalanceCents: 325, nextCreatorExpiry: new Date(Date.now() + 50).toISOString() });
    const usd = (locale: string, amount: number) => new Intl.NumberFormat(locale, { style: 'currency', currency: 'USD' }).format(amount);
    assert.equal(container.querySelector('strong')?.textContent, usd('fr', 3.25));
    await act(async () => {
      for (let attempt = 0; attempt < 50 && pending.length < 2; attempt++) {
        await new Promise(resolve => setTimeout(resolve, 50));
      }
    });
    assert.equal(pending.length, 2, 'the next grant expiry refreshes the balance');
    await send(1, { balance: 99, creatorBalanceCents: 75 });
    assert.equal(container.querySelector('strong')?.textContent, usd('fr', 0.75));

    await act(async () => dom.window.dispatchEvent(new dom.window.Event('wallet:invalidate')));
    const other = { ...creator, accountId: 'owner-b', accessToken: 'token-b', locale: 'es' };
    await render(other);
    assert.match(container.textContent!, /Cargando/);
    assert.equal(pending[3].authorization, 'Bearer token-b');
    await send(2, { balance: 100, creatorBalanceCents: 900 });
    assert.match(container.textContent!, /Cargando/);
    await send(3, { balance: 100, creatorBalanceCents: 0 });
    assert.equal(container.querySelector('strong')?.textContent, usd('es', 0));
    await act(async () => dom.window.dispatchEvent(new dom.window.Event('wallet:invalidate')));
    await send(4, { balance: 100 });
    assert.match(container.textContent!, /No disponible/);
    await render({ authStatus: 'loggedOut', locale: 'en' });
    assert.match(container.textContent!, /Sign in/);
  } finally {
    await act(async () => root.unmount());
    dom.window.close();
    for (const [key, descriptor] of saved) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else Reflect.deleteProperty(globalThis, key);
    }
  }
});
