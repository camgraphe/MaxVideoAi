import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { JSDOM } from 'jsdom';
import { CREATOR_CREDIT_MODELS } from '../frontend/lib/creator-credit-engines';
import { DEFAULT_BILLING_COPY } from '../frontend/app/(core)/billing/_lib/billing-copy';

(globalThis as typeof globalThis & { React: typeof React }).React = React;

async function loadBillingPresentation() {
  const require = createRequire(import.meta.url);
  const previousCssLoader = require.extensions['.css'];
  require.extensions['.css'] = (module) => {
    const classes = new Proxy({}, { get: (_target, property) => String(property) });
    module.exports = { __esModule: true, default: classes };
  };
  try {
    const [{ BillingWalletOverview }, { WalletCheckoutSummary }, { ReceiptsPanel }, { WalletTopupPanel }, { BillingCheckoutReturnNotice }] = await Promise.all([
      import('../frontend/app/(core)/billing/_components/BillingWalletOverview'),
      import('../frontend/app/(core)/billing/_components/WalletCheckoutSummary'),
      import('../frontend/app/(core)/billing/_components/ReceiptsPanel'),
      import('../frontend/app/(core)/billing/_components/WalletTopupPanel'),
      import('../frontend/app/(core)/billing/_components/BillingCheckoutReturnNotice'),
    ]);
    return { BillingWalletOverview, WalletCheckoutSummary, ReceiptsPanel, WalletTopupPanel, BillingCheckoutReturnNotice };
  } finally {
    if (previousCssLoader) require.extensions['.css'] = previousCssLoader;
    else delete require.extensions['.css'];
  }
}

test('wallet overview makes the available balance, refresh action, and billing documents explicit', async () => {
  const { BillingWalletOverview } = await loadBillingPresentation();
  const markup = renderToStaticMarkup(React.createElement(BillingWalletOverview, {
    copy: DEFAULT_BILLING_COPY,
    stripeMode: 'test',
    wallet: { balance: 42.5, currency: 'USD' },
    walletStatus: 'ready',
    onRefresh() {},
  }));
  const document = new JSDOM(markup).window.document;

  assert.match(document.querySelector('[data-wallet-balance]')?.textContent ?? '', /\$42\.50/);
  assert.equal(
    document.querySelector('button')?.textContent?.trim(),
    DEFAULT_BILLING_COPY.wallet.refreshBalance,
  );
  assert.equal(
    document.querySelector('a[href="#billing-history-title"]')?.textContent?.trim(),
    DEFAULT_BILLING_COPY.receipts.openDocuments,
  );
  assert.match(document.body.textContent ?? '', new RegExp(DEFAULT_BILLING_COPY.hero.testMode));
});

test('creator funds are separate from purchased funds and show the current model restrictions in each locale', async () => {
  const { BillingWalletOverview } = await loadBillingPresentation();
  for (const locale of ['en', 'fr', 'es']) {
    const copy = JSON.parse(readFileSync(`frontend/messages/${locale}.json`, 'utf8')).workspace.billing;
    const markup = renderToStaticMarkup(React.createElement(BillingWalletOverview, {
      copy,
      stripeMode: 'disabled',
      wallet: { balance: 42.5, creatorBalanceCents: 300, currency: 'USD' },
      walletStatus: 'ready',
      onRefresh() {},
    }));
    const doc = new JSDOM(markup).window.document;
    assert.equal(doc.querySelector('[data-wallet-balance]')?.textContent, '$42.50');
    assert.ok(doc.body.textContent?.includes(copy.wallet.creatorBalanceLabel.replace('{amount}', '$3.00')));
    assert.equal(doc.querySelector('summary')?.textContent, copy.wallet.creatorModelsLabel);
    const details = doc.querySelector('details')!;
    assert.deepEqual(
      [...details.querySelectorAll('dl > div')].map((row) => [row.querySelector('dt')?.textContent, row.querySelector('dd')?.textContent]),
      CREATOR_CREDIT_MODELS.map(({ label, resolutions }) => [label, resolutions.join(' · ')]),
    );
    if (!CREATOR_CREDIT_MODELS.length) assert.ok(details.textContent?.includes(copy.wallet.creatorModelsEmpty));
  }
});

test('checkout summary separates the quoted payment from USD wallet credits', async () => {
  const { WalletCheckoutSummary } = await loadBillingPresentation();
  const markup = renderToStaticMarkup(React.createElement(WalletCheckoutSummary, {
    copy: DEFAULT_BILLING_COPY,
    creditsLabel: '$25',
    paymentAmountLabel: '€23.10',
    quoteLoading: false,
    quoteError: null,
    isTopupStarting: false,
    onCheckout() {},
  }, React.createElement('p', { 'data-wallet-loading': '' }, 'Loading secure payment options…')));
  const document = new JSDOM(markup).window.document;
  const rows = Array.from(document.querySelectorAll('dl > div')).map((row) => row.textContent?.trim());

  assert.deepEqual(rows.slice(0, 2), [
    `${DEFAULT_BILLING_COPY.wallet.paymentAmount}€23.10`,
    `${DEFAULT_BILLING_COPY.wallet.creditsReceived}$25`,
  ]);
  assert.match(
    document.querySelector('button')?.textContent ?? '',
    /Continue to Stripe/,
  );
  assert.ok(document.querySelector('button')!.compareDocumentPosition(document.querySelector('[data-wallet-loading]')!) & document.defaultView!.Node.DOCUMENT_POSITION_FOLLOWING);
  assert.ok(document.querySelector('[role="img"][aria-label="Stripe"]'));
  assert.match(document.querySelector('.checkoutTrust')?.textContent ?? '', /Secure payment by/);
});

test('billing copy exposes the paid-versus-received distinction in every locale', () => {
  for (const locale of ['en', 'fr', 'es']) {
    const dictionary = JSON.parse(readFileSync(`frontend/messages/${locale}.json`, 'utf8'));
    const wallet = dictionary.workspace.billing.wallet;
    assert.equal(typeof wallet.paymentAmount, 'string');
    assert.ok(wallet.paymentAmount.length > 0);
    assert.equal(typeof wallet.creditsReceived, 'string');
    assert.ok(wallet.creditsReceived.length > 0);
    assert.notEqual(wallet.paymentAmount, wallet.creditsReceived);
  }
});

test('checkout return displays a verified credit amount and document only after a receipt is available', async () => {
  const { BillingCheckoutReturnNotice } = await loadBillingPresentation();
  const props = {
    copy: DEFAULT_BILLING_COPY, href: null, status: 'success' as const, checkoutSessionId: 'cs_live_exactRecharge',
    formatCredits: (cents: number, currency: string) => `${currency} ${(cents / 100).toFixed(2)}`,
    onVerify() {},
  };
  const pending = renderToStaticMarkup(React.createElement(BillingCheckoutReturnNotice, {
    ...props, reconciliationStatus: 'delayed',
  }));
  assert.match(pending, /Verifying your payment/);
  assert.match(pending, /Check again/);
  assert.doesNotMatch(pending, /View receipt|USD 12\.50 added/);

  const confirmed = renderToStaticMarkup(React.createElement(BillingCheckoutReturnNotice, {
    ...props, reconciliationStatus: 'confirmed',
    receipt: {
      id: 8, type: 'topup', amount_cents: 1250, currency: 'USD', description: null,
      created_at: '2026-12-01T10:00:00Z', job_id: null, tax_amount_cents: null, discount_amount_cents: null,
      document_type: 'receipt', document_url: 'https://pay.example.test/receipt/8',
    },
  }));
  const document = new JSDOM(confirmed).window.document;
  assert.equal(document.querySelector('strong')?.textContent, 'USD 12.50 added');
  assert.equal(document.querySelector('a')?.getAttribute('href'), 'https://pay.example.test/receipt/8');
});

test('billing history separates Stripe documents from wallet activity', async () => {
  const { ReceiptsPanel } = await loadBillingPresentation();
  const markup = renderToStaticMarkup(React.createElement(ReceiptsPanel, {
    copy: DEFAULT_BILLING_COPY,
    dateFormatter: new Intl.DateTimeFormat('en-US', { timeZone: 'UTC' }),
    formatMoney: (amountCents: number, currency: string) => `${currency} ${(amountCents / 100).toFixed(2)}`,
    onExportCsv() {},
    onLoadMoreReceipts() {},
    onSelectReceiptsView() {},
    onToggleReceipts() {},
    receipts: { items: [], nextCursor: null, loading: false, error: null },
    receiptsCollapsed: false,
    receiptsView: 'documents',
    visibleReceipts: [{
      id: 7,
      type: 'topup',
      amount_cents: 2500,
      currency: 'USD',
      payment_amount_cents: 2682,
      payment_currency: 'EUR',
      description: 'Wallet top-up',
      created_at: '2026-09-08T09:30:00.000Z',
      job_id: null,
      tax_amount_cents: null,
      discount_amount_cents: null,
      document_type: 'receipt',
      document_label: 'Stripe receipt',
      document_url: 'https://pay.example.test/receipt/7',
    }],
  }));
  const document = new JSDOM(markup).window.document;

  assert.match(document.querySelector('dl')?.textContent ?? '', /Amount paid.*EUR 26\.82/);
  assert.match(document.querySelector('dl')?.textContent ?? '', /Wallet movement.*USD 25\.00/);
  assert.equal(document.querySelectorAll('details').length, 1);
  assert.equal(document.querySelectorAll('[role="tab"]').length, 2);
  assert.equal(document.querySelector('[role="tab"][aria-selected="true"]')?.textContent?.trim(), 'Documents');
  assert.match(document.querySelector('summary')?.textContent ?? '', /USD 25\.00/);
  assert.equal(document.querySelector('a[href="https://pay.example.test/receipt/7"]')?.getAttribute('target'), '_blank');
});

test('billing local styles preserve touch targets and reduced-motion behavior', () => {
  const styles = [
    'frontend/app/(core)/billing/_components/billing-layout.module.css',
    'frontend/app/(core)/billing/_components/billing-topup.module.css',
    'frontend/app/(core)/billing/_components/billing-receipts.module.css',
  ].map((path) => readFileSync(path, 'utf8')).join('\n');

  assert.match(styles, /min-height:\s*44px/);
  assert.match(styles, /prefers-reduced-motion:\s*reduce/);
});


test('currency selector displays the quoted currency while enabled options are still loading', async () => {
  const { WalletTopupPanel } = await loadBillingPresentation();
  const noop = () => {};
  const markup = renderToStaticMarkup(React.createElement(WalletTopupPanel, {
    applyCustomAmount: noop, checkoutCaptchaError: null, checkoutCaptchaRequired: false,
    checkoutCaptchaResetGeneration: 0, checkoutCaptchaToken: null, takeCheckoutCaptchaToken: () => null, copy: DEFAULT_BILLING_COPY,
    currencyLoading: true, currencyOptions: ['USD'], currencyStatus: 'Detecting currencies…',
    currencyStatusClass: '', customAmountCents: null, customAmountError: null, customAmountInput: '',
    customAmountInputRef: null, customAmountValid: false, customCardActive: false,
    formatUsdAmount: (cents) => `$${cents / 100}`, handleCheckoutCaptchaError: noop,
    handleCheckoutCaptchaRequired: noop, handleCheckoutCaptchaToken: noop, handleCurrencyChange: noop,
    handleExpressTopupFailed: noop, handleExpressTopupStarted: noop, handleTopUp: noop,
    isTopupStarting: false, hostedCheckoutStarting: false, locale: 'en', normalizedChargeCurrency: 'EUR', onCustomAmountInputChange: noop,
    onOpenCustomAmountEditor: noop, onPresetSelected: noop,
    quoteError: null, quoteLoading: false, selectedTopupAmountLabel: '$10', selectedTopupCents: 1000,
    selectedTopupPaymentLabel: '€8.60', session: null,
    stripePromise: null, turnstileSiteKey: '', wallet: null,
  }));
  const document = new JSDOM(markup).window.document;
  const select = document.querySelector('select')!;
  assert.equal(select.value, 'EUR');
  assert.equal(select.disabled, true);
  assert.equal(select.selectedOptions[0].textContent, 'EUR');
  assert.match(document.body.textContent ?? '', /€8.60/);
});

test('receipt document and support links have 44px touch targets', () => {
  const css = readFileSync('frontend/app/(core)/billing/_components/billing-receipts.module.css', 'utf8');
  assert.match(css, /\.receiptDetails a\s*\{[^}]*min-height:\s*44px/);
});
