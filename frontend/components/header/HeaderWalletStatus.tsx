'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Wallet } from 'lucide-react';
import { UIIcon } from '@/components/ui/UIIcon';
import { AppGlyph } from '@/components/app/AppGlyph';
import { ButtonLink } from '@/components/ui/Button';

type HeaderTranslate = (key: string, fallback: string) => string | undefined;

type HeaderWalletStatusProps = {
  localQa?: boolean;
  promptId: string;
  t: HeaderTranslate;
  wallet: { balance: number } | null;
  walletLoading: boolean;
  walletPromptOpen: boolean;
  onOpenPrompt: () => void;
  onSchedulePromptClose: () => void;
};

export function HeaderWalletStatus({
  localQa = false,
  promptId,
  t,
  wallet,
  walletLoading,
  walletPromptOpen,
  onOpenPrompt,
  onSchedulePromptClose,
}: HeaderWalletStatusProps) {
  const walletAmount = localQa ? 'QA local' : wallet ? `$${wallet.balance.toFixed(2)}` : walletLoading ? '...' : '--';
  const walletBaseLabel = t('workspace.header.wallet.label', 'Wallet') ?? 'Wallet';
  const missingLabel = walletLoading
    ? t('workspace.header.wallet.loading', 'Loading…') ?? 'Loading…'
    : t('workspace.header.wallet.unavailable', 'Unavailable') ?? 'Unavailable';
  const walletLabel = localQa ? 'Wallet QA local — données de test' : `${walletBaseLabel}: ${wallet ? walletAmount : missingLabel}`;
  const billingHref = localQa ? 'https://maxvideoai.com/billing' : '/billing';
  const [hovering, setHovering] = useState(false);
  useEffect(() => {
    if (!hovering || walletPromptOpen) return;
    const timer = window.setTimeout(onOpenPrompt, 160);
    return () => window.clearTimeout(timer);
  }, [hovering, walletPromptOpen, onOpenPrompt]);

  return (
    <div
      className="relative shrink-0"
      // Dismissing a dialog can fire mouseenter under a stationary cursor.
      // Wait for a hover so leaving the viewer can cross the wallet safely.
      onPointerMove={walletPromptOpen || hovering ? undefined : (event) => {
        if (event.pointerType !== 'touch' && !event.buttons) setHovering(true);
      }}
      onFocusCapture={() => setHovering(false)}
      onMouseEnter={walletPromptOpen ? onOpenPrompt : undefined}
      onMouseLeave={() => { setHovering(false); onSchedulePromptClose(); }}
    >
      <Link
        href={billingHref}
        target={localQa ? '_blank' : undefined}
        rel={localQa ? 'noopener noreferrer' : undefined}
        prefetch={false}
        className="app-wallet-trigger flex !min-h-11 w-[72px] items-center justify-center gap-1 rounded-input border border-hairline bg-surface px-2 py-1 text-text-primary shadow-sm transition-colors hover:border-border-hover hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:gap-1.5 lg:w-24 lg:gap-2 lg:px-3"
        aria-label={walletLabel}
        aria-describedby={walletPromptOpen ? promptId : undefined}
        onFocus={onOpenPrompt}
        onBlur={onSchedulePromptClose}
      >
        <UIIcon icon={Wallet} size={16} className="app-wallet-legacy-icon text-text-primary" />
        <span hidden className="app-wallet-glyph"><AppGlyph name="wallet" /></span>
        <span className="app-wallet-copy"><span hidden className="app-wallet-label">{walletBaseLabel}</span>
        <span className="max-w-[5rem] truncate text-xs font-semibold tracking-normal text-text-primary sm:max-w-none sm:text-sm">
          {localQa || wallet ? walletAmount : <><span className="app-wallet-fallback">{walletAmount}</span><span hidden className="app-wallet-state">{missingLabel}</span></>}
        </span></span>
      </Link>
      {walletPromptOpen ? (
        <div
          id={promptId}
          role="status"
          className="absolute right-0 top-full z-10 mt-2 w-64 rounded-card border border-hairline bg-surface p-3 text-left text-xs text-text-primary shadow-card"
          onMouseEnter={onOpenPrompt}
          onMouseLeave={onSchedulePromptClose}
        >
          <p className="text-[11px] font-semibold uppercase tracking-micro text-text-secondary">
            {localQa ? 'Session Google réelle' : t('workspace.header.walletTopUp.label', 'Top up available')}
          </p>
          <p className="mt-1 text-sm text-text-primary">
            {localQa ? 'Wallet et bibliothèque : données de test locales. Le solde de votre compte MaxVideoAI n’est pas affiché ici.' : t('workspace.header.walletTopUp.copy', 'Click to add funds and keep generating without interruption.')}
          </p>
          <div className={`mt-3 grid ${localQa ? 'grid-cols-1' : 'grid-cols-2'} gap-2`}>
            <ButtonLink
              href={billingHref}
              target={localQa ? '_blank' : undefined}
              rel={localQa ? 'noopener noreferrer' : undefined}
              prefetch={false}
              size="sm"
              className="shadow-card"
              onFocus={onOpenPrompt}
              onBlur={onSchedulePromptClose}
            >
              {localQa ? 'Voir mon vrai wallet ↗' : t('workspace.header.walletTopUp.cta', 'Top up')}
            </ButtonLink>
            {!localQa ? <ButtonLink
              href="/billing#billing-history-title"
              prefetch={false}
              size="sm"
              variant="outline"
              onFocus={onOpenPrompt}
              onBlur={onSchedulePromptClose}
            >
              {t('workspace.header.walletTopUp.documentsCta', 'Documents')}
            </ButtonLink> : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
