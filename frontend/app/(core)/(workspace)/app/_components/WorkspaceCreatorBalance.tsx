'use client';

import { useEffect } from 'react';
import useSWR from 'swr';
import type { useRequireAuth } from '@/hooks/useRequireAuth';

const balanceCopy = {
  en: { label: 'Creator balance', loading: 'Loading…', unavailable: 'Unavailable', guest: 'Sign in to see your balance' },
  fr: { label: 'Solde Créateur', loading: 'Chargement…', unavailable: 'Indisponible', guest: 'Connectez-vous pour voir votre solde' },
  es: { label: 'Saldo de creador', loading: 'Cargando…', unavailable: 'No disponible', guest: 'Inicia sesión para ver tu saldo' },
};

type WorkspaceCreatorBalanceProps = {
  authStatus: ReturnType<typeof useRequireAuth>['authStatus'];
  accountId?: string | null;
  accessToken?: string | null;
  locale: string;
};

async function readCreatorBalance(accessToken: string) {
  const response = await fetch('/api/wallet', {
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: 'no-store',
  });
  if (!response.ok) throw new Error('Creator balance unavailable');
  const wallet = await response.json();
  if (!Number.isSafeInteger(wallet?.creatorBalanceCents) || wallet.creatorBalanceCents < 0) {
    throw new Error('Creator balance unavailable');
  }
  return {
    cents: wallet.creatorBalanceCents as number,
    expiresAt: typeof wallet.nextCreatorExpiry === 'string' ? Date.parse(wallet.nextCreatorExpiry) : null,
  };
}

export function WorkspaceCreatorBalance({ authStatus, accountId, accessToken, locale }: WorkspaceCreatorBalanceProps) {
  const language = locale.split('-')[0];
  const copy = balanceCopy[language === 'fr' || language === 'es' ? language : 'en'];
  const canRead = Boolean(authStatus === 'authed' && accountId && accessToken);
  const { data, error, mutate } = useSWR(
    canRead ? ['workspace-creator-balance', accountId] : null,
    () => readCreatorBalance(accessToken!),
    {
      keepPreviousData: false,
      refreshInterval: balance => balance?.expiresAt && Number.isFinite(balance.expiresAt)
        ? Math.min(86_400_000, Math.max(1000, balance.expiresAt - Date.now() + 1000))
        : 0,
    },
  );

  useEffect(() => {
    if (!canRead) return;
    const refresh = () => { void mutate(); };
    window.addEventListener('wallet:invalidate', refresh);
    return () => window.removeEventListener('wallet:invalidate', refresh);
  }, [canRead, mutate]);

  let value = copy.loading;
  if (authStatus === 'loggedOut') value = copy.guest;
  if (authStatus === 'authed') {
    if (!canRead || error) value = copy.unavailable;
    else if (data) value = new Intl.NumberFormat(locale, { style: 'currency', currency: 'USD' }).format(data.cents / 100);
  }
  return (
    <span className="inline-flex flex-wrap items-baseline gap-x-1.5" aria-live="polite" aria-atomic="true">
      <span>{copy.label}</span><strong className="tabular-nums">{value}</strong>
    </span>
  );
}
