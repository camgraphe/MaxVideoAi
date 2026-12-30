'use client';

import { useState, type ChangeEvent, type Ref } from 'react';
import type { Stripe } from '@stripe/stripe-js';
import { TurnstileChallenge } from './TurnstileChallenge';
import { WalletAmountPicker } from './WalletAmountPicker';
import { WalletCheckoutSummary } from './WalletCheckoutSummary';
import { WalletExpressCheckout } from './WalletExpressCheckout';
import type { BillingCopy } from '../_lib/billing-copy';
import type { BillingSession } from '../_lib/billing-types';
import styles from './billing-topup.module.css';

type WalletTopupPanelProps = {
  applyCustomAmount: () => void;
  checkoutCaptchaError: string | null;
  checkoutCaptchaRequired: boolean;
  checkoutCaptchaResetGeneration: number;
  checkoutCaptchaToken: string | null;
  takeCheckoutCaptchaToken: () => string | null;
  copy: BillingCopy;
  currencyLoading: boolean;
  currencyOptions: string[];
  currencyStatus: string;
  currencyStatusClass: string;
  customAmountCents: number | null;
  customAmountError: string | null;
  customAmountInput: string;
  customAmountInputRef: Ref<HTMLInputElement>;
  customAmountValid: boolean;
  customCardActive: boolean;
  formatUsdAmount: (amountCents: number) => string;
  handleCheckoutCaptchaError: () => void;
  handleCheckoutCaptchaRequired: () => void;
  handleCheckoutCaptchaToken: (token: string | null) => void;
  handleCurrencyChange: (event: ChangeEvent<HTMLSelectElement>) => void;
  handleExpressTopupFailed: (amountCents: number, reason?: string) => void;
  handleExpressTopupStarted: (amountCents: number) => void;
  handleTopUp: () => void;
  isTopupStarting: boolean;
  hostedCheckoutStarting: boolean;
  hostedCheckoutRedirecting?: boolean;
  locale: string;
  normalizedChargeCurrency: string;
  onCustomAmountInputChange: (value: string) => void;
  onOpenCustomAmountEditor: () => void;
  onPresetSelected: (amountCents: number) => void;
  quoteError: string | null;
  quoteLoading: boolean;
  selectedTopupAmountLabel: string;
  selectedAmountTooLarge: boolean;
  selectedTopupCents: number;
  selectedTopupPaymentLabel: string | null;
  session: BillingSession;
  stripePromise: Promise<Stripe | null> | null;
  retryStripeConnection?: () => void;
  turnstileSiteKey: string;
  wallet: { balance: number; currency: string; hasCompletedTopUp?: boolean } | null;
};

export function WalletTopupPanel(props: WalletTopupPanelProps) {
  const {
    applyCustomAmount,
    checkoutCaptchaError,
    checkoutCaptchaRequired,
    checkoutCaptchaResetGeneration,
    checkoutCaptchaToken,
    takeCheckoutCaptchaToken,
    copy,
    currencyLoading,
    currencyOptions,
    currencyStatus,
    currencyStatusClass,
    customAmountCents,
    customAmountError,
    customAmountInput,
    customAmountInputRef,
    customAmountValid,
    customCardActive,
    formatUsdAmount,
    handleCheckoutCaptchaError,
    handleCheckoutCaptchaRequired,
    handleCheckoutCaptchaToken,
    handleCurrencyChange,
    handleExpressTopupFailed,
    handleExpressTopupStarted,
    handleTopUp,
    isTopupStarting,
    hostedCheckoutStarting,
    hostedCheckoutRedirecting,
    locale,
    normalizedChargeCurrency,
    onCustomAmountInputChange,
    onOpenCustomAmountEditor,
    onPresetSelected,
    quoteError,
    quoteLoading,
    selectedTopupAmountLabel,
    selectedAmountTooLarge,
    selectedTopupCents,
    selectedTopupPaymentLabel,
    session,
    stripePromise,
    retryStripeConnection,
    turnstileSiteKey,
    wallet,
  } = props;

  // A fresh challenge belongs to hosted checkout unless the customer opts in.
  // Claiming its proof rotates the widget. Keep the chosen wallet mounted
  // across that rotation so its pending request and session survive.
  const [expressGeneration, setExpressGeneration] = useState<number | null>(null);
  const needsProof = checkoutCaptchaRequired && !checkoutCaptchaToken;
  const expressChosen = checkoutCaptchaRequired && expressGeneration !== null;
  const expressClaimed = expressChosen && expressGeneration !== checkoutCaptchaResetGeneration;
  const canPrepare = !checkoutCaptchaRequired || expressClaimed || (expressChosen && !needsProof);

  return (
    <section className={styles.fundingSurface} aria-labelledby="billing-funding-title">
      <h2 id="billing-funding-title" className="sr-only">{copy.wallet.addCreditsTitle}</h2>

      <div className={styles.fundingBody}>
        <WalletAmountPicker
          disabled={isTopupStarting}
          applyCustomAmount={applyCustomAmount}
          copy={copy}
          customAmountCents={customAmountCents}
          customAmountError={customAmountError}
          customAmountInput={customAmountInput}
          customAmountInputRef={customAmountInputRef}
          customAmountValid={customAmountValid}
          customCardActive={customCardActive}
          formatUsdAmount={formatUsdAmount}
          onCustomAmountInputChange={onCustomAmountInputChange}
          onOpenCustomAmountEditor={onOpenCustomAmountEditor}
          onPresetSelected={onPresetSelected}
          selectedTopupCents={selectedTopupCents}
        />

        {!selectedAmountTooLarge && <section
          className={styles.reviewSection}
          aria-labelledby="billing-review-title"
          hidden={customCardActive && Boolean(customAmountError)}
        >
          <div className={styles.reviewHeading}>
            <div className={styles.stepHeading}>
              <span>2</span>
              <span>
                <strong id="billing-review-title">{copy.wallet.stepReview}</strong>
              </span>
            </div>
            <CurrencySelect
              copy={copy}
              currencyLoading={currencyLoading || isTopupStarting}
              currencyOptions={currencyOptions}
              currencyStatus={currencyStatus}
              currencyStatusClass={currencyStatusClass}
              normalizedChargeCurrency={normalizedChargeCurrency}
              onChange={handleCurrencyChange}
            />
          </div>

          <WalletCheckoutSummary
            copy={copy}
            creditsLabel={selectedTopupAmountLabel}
            paymentAmountLabel={selectedTopupPaymentLabel}
            quoteLoading={quoteLoading}
            quoteError={quoteError}
            isTopupStarting={isTopupStarting}
            needsProof={needsProof && !expressClaimed}
            isRedirecting={hostedCheckoutRedirecting}
            onCheckout={() => {
              setExpressGeneration(null);
              if (!needsProof) handleTopUp();
            }}
            securityCheck={checkoutCaptchaRequired && !expressClaimed && !hostedCheckoutStarting ? (
              <section className={styles.securityCheck} aria-live="polite">
                <strong>{copy.wallet.captchaPrompt}</strong>
                {session?.user?.id && stripePromise ? (
                  <label className="flex min-h-[44px] cursor-pointer items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={expressChosen}
                      disabled={currencyLoading || quoteLoading || isTopupStarting}
                      onChange={(event) => setExpressGeneration(event.target.checked ? checkoutCaptchaResetGeneration : null)}
                    />
                    {copy.wallet.expressVerification}
                  </label>
                ) : null}
                {turnstileSiteKey ? (
                  <div className="mt-3">
                    <TurnstileChallenge
                      locale={locale}
                      siteKey={turnstileSiteKey}
                      onToken={handleCheckoutCaptchaToken}
                      onError={handleCheckoutCaptchaError}
                      resetGeneration={checkoutCaptchaResetGeneration}
                    />
                  </div>
                ) : null}
                {checkoutCaptchaError || checkoutCaptchaToken ? (
                  <p data-error={Boolean(checkoutCaptchaError)}>
                    {checkoutCaptchaError ?? copy.wallet.captchaComplete}
                  </p>
                ) : null}
              </section>
            ) : null}
          >
            {session?.user?.id ? (
              <WalletExpressCheckout
                key={session.user.id}
                enabled={!currencyLoading && !quoteLoading && !hostedCheckoutStarting && canPrepare}
                explicitlyRequested={expressChosen}
                amountCents={selectedTopupCents}
                chargeCurrency={normalizedChargeCurrency}
                locale={locale}
                captchaToken={checkoutCaptchaToken}
                takeCaptchaToken={takeCheckoutCaptchaToken}
                captchaSiteKey={turnstileSiteKey}
                session={session}
                stripePromise={stripePromise}
                onRetryConnection={retryStripeConnection}
                labels={{
                  expressTitle: copy.wallet.expressTitle,
                  expressLoading: copy.wallet.expressLoading,
                  expressSlow: copy.wallet.expressSlow,
                  expressRetry: copy.wallet.expressRetry,
                  expressUnavailable: copy.wallet.expressUnavailable,
                  expressError: copy.wallet.expressError,
                  expressClosed: copy.wallet.expressClosed,
                  expressAriaLabel: copy.wallet.expressAriaLabel,
                  rateLimited: copy.wallet.rateLimited,
                  checkoutPaused: copy.wallet.checkoutPaused,
                  checkoutPaymentPending: copy.wallet.checkoutPaymentPending,
                }}
                onCaptchaRequired={() => {
                  setExpressGeneration(null);
                  handleCheckoutCaptchaRequired();
                }}
                onPaymentStarted={handleExpressTopupStarted}
                onPaymentFailed={handleExpressTopupFailed}
              />
            ) : null}
          </WalletCheckoutSummary>
        </section>}

        {wallet && wallet.balance < 2 ? <p className="mt-3 text-sm text-state-warning">{copy.wallet.lowBalance}</p> : null}
      </div>
    </section>
  );
}

function CurrencySelect({
  copy,
  currencyLoading,
  currencyOptions,
  currencyStatus,
  currencyStatusClass,
  normalizedChargeCurrency,
  onChange,
}: {
  copy: BillingCopy;
  currencyLoading: boolean;
  currencyOptions: string[];
  currencyStatus: string;
  currencyStatusClass: string;
  normalizedChargeCurrency: string;
  onChange: (event: ChangeEvent<HTMLSelectElement>) => void;
}) {
  return (
    <div className={styles.currencyField}>
      <label htmlFor="billing-currency-select">{copy.wallet.currencyLabel}</label>
      <select
        id="billing-currency-select"
        value={normalizedChargeCurrency}
        onChange={onChange}
        disabled={currencyLoading}
      >
        {!currencyOptions.includes(normalizedChargeCurrency) ? (
          <option value={normalizedChargeCurrency} disabled>{normalizedChargeCurrency}</option>
        ) : null}
        {currencyOptions.map((option) => <option key={option} value={option}>{option}</option>)}
      </select>
      <p className={`${currencyStatusClass} ${!currencyLoading && !currencyStatusClass.includes('warning') ? 'sr-only' : ''}`} data-error={currencyStatusClass.includes('warning')}>{currencyStatus}</p>
    </div>
  );
}
