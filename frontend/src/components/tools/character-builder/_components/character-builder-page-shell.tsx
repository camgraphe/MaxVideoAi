'use client';

import type { ReactNode } from 'react';
import { AppSidebar } from '@/components/AppSidebar';
import { HeaderBar } from '@/components/HeaderBar';
import { Card } from '@/components/ui/Card';
import { useI18n } from '@/lib/i18n/I18nProvider';
import { ToolSignInDialog } from '../../ToolSignInDialog.client';
import { buildLoginHref } from '@/lib/auth-entry-href';
import type { CharacterCopy } from '../_lib/character-builder-copy';

export function CharacterBuilderPageFrame({
  children,
  overlays,
}: {
  children: ReactNode;
  overlays?: ReactNode;
}) {
  return (
    <div className="flex h-[calc(100dvh-var(--app-bottom-nav-height,0px))] min-h-0 flex-col overflow-hidden bg-bg">
      <HeaderBar />
      <div className="flex min-h-0 flex-1 min-w-0 flex-col xl:flex-row">
        <div className="hidden xl:block">
          <AppSidebar />
        </div>
        <main className="flex-1 min-h-0 min-w-0 overflow-hidden p-2 sm:p-3">
          {children}
        </main>
      </div>
      {overlays}
    </div>
  );
}

export function CharacterBuilderLoadingSkeleton() {
  return (
    <CharacterBuilderPageFrame>
      <div className="space-y-4 animate-pulse">
        <div className="h-40 rounded-card border border-border bg-surface" />
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1.4fr)_360px]">
          <div className="h-[720px] rounded-card border border-border bg-surface" />
          <div className="h-[560px] rounded-card border border-border bg-surface" />
        </div>
      </div>
    </CharacterBuilderPageFrame>
  );
}

export function CharacterBuilderDisabledState({ title, body }: { title: string; body: string }) {
  return (
    <CharacterBuilderPageFrame>
      <Card className="border border-border p-6">
        <h1 className="text-2xl font-semibold text-text-primary">{title}</h1>
        <p className="mt-2 text-sm text-text-secondary">{body}</p>
      </Card>
    </CharacterBuilderPageFrame>
  );
}

export function CharacterBuilderAuthGateModal({
  open,
  copy,
  loginRedirectTarget,
  onClose,
}: {
  open: boolean;
  copy: CharacterCopy;
  loginRedirectTarget: string;
  onClose: () => void;
}) {
  const { locale } = useI18n();
  if (!open) return null;
  return <ToolSignInDialog copy={copy.authGate} onClose={onClose}
    signUp={buildLoginHref({ mode: 'signup', nextPath: loginRedirectTarget, locale })}
    signIn={buildLoginHref({ mode: 'signin', nextPath: loginRedirectTarget, locale })} />;
}
