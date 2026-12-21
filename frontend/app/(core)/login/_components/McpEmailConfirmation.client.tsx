'use client';

import { useEffect, useRef, type ReactNode, type Ref } from 'react';
import { Mail, MailWarning } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import type { AuthCopy } from '../_lib/login-copy';
import type { McpConfirmation } from '../_hooks/useMcpConfirmation';

type Props = {
  authCopy: AuthCopy;
  screen: McpConfirmation;
  email: string;
  emailRef: Ref<HTMLInputElement>;
  emailError?: string;
  onEmailChange: (email: string) => void;
  busy: boolean;
  seconds: number;
  status: string | null;
  error: string | null;
  onResend: () => void;
  onLeave: (action: 'edit' | 'resume') => void;
  children: ReactNode;
};

export function McpEmailConfirmation({
  authCopy, screen, email, emailRef, emailError, onEmailChange, busy, seconds,
  status, error, onResend, onLeave, children,
}: Props) {
  const title = useRef<HTMLHeadingElement>(null);
  const copy = authCopy.mcpConfirmation;
  const failed = screen === 'failed';
  const Icon = failed ? MailWarning : Mail;

  useEffect(() => {
    title.current?.focus({ preventScroll: true });
    document.scrollingElement?.scrollTo({ top: 0, behavior: 'instant' });
  }, [screen]);

  return (
    <main className="flex min-h-dvh items-center justify-center bg-bg px-4 pb-28 pt-6 min-[1200px]:py-8">
      <section aria-labelledby="confirmation-title" className="w-full max-w-md space-y-5 rounded-card border border-border bg-surface p-5 text-sm text-text-primary shadow-card sm:p-7">
        <header className="space-y-2 text-center">
          <span className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-bg text-brand">
            <Icon aria-hidden="true" size={24} strokeWidth={1.75} />
          </span>
          <h1 id="confirmation-title" ref={title} tabIndex={-1} className="text-xl font-semibold outline-none">
            {failed ? copy.failedTitle : copy.title}
          </h1>
          {failed
            ? <p className="leading-5 text-text-secondary">{copy.failedBody}</p>
            : <p className="font-medium text-text-secondary [overflow-wrap:anywhere]"><bdi>{email}</bdi></p>}
        </header>
        {children}
        {!failed && (
          <ol className="space-y-3 rounded-input bg-bg p-4 leading-5" role="list">
            {[copy.open, copy.confirm, copy.authorize].map((step, index) => (
              <li key={step} className="flex gap-3">
                <span aria-hidden="true" className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-border bg-surface text-xs font-semibold">{index + 1}</span>
                {step}
              </li>
            ))}
          </ol>
        )}
        <div className="space-y-2">
          {failed && (
            <form id="resend-link" method="post" noValidate onSubmit={(event) => { event.preventDefault(); onResend(); }} className="space-y-1">
              <label htmlFor="auth-email">{authCopy.fields.email}</label>
              <Input id="auth-email" type="email" autoComplete="email" required ref={emailRef}
                className="min-h-11" value={email} onChange={(event) => onEmailChange(event.target.value)}
                disabled={busy} aria-invalid={Boolean(emailError)} aria-describedby={emailError ? 'auth-email-error' : undefined} />
              {emailError && <p role="alert" id="auth-email-error" className="text-state-warning">{emailError}</p>}
            </form>
          )}
          <div role="status" className="text-text-secondary empty:hidden">{status}</div>
          {error && <p role="alert" className="text-state-warning">{error}</p>}
          <Button
            type={failed ? 'submit' : 'button'}
            form={failed ? 'resend-link' : undefined}
            onClick={failed ? undefined : onResend}
            className="w-full"
            disabled={busy || seconds > 0}
            aria-busy={busy}
            data-testid="resend-confirmation"
          >
            {copy.resend}{seconds > 0 && <span className="tabular-nums">({seconds} s)</span>}
          </Button>
          {!failed && (
            <Button className="w-full" variant="outline" disabled={busy} onClick={() => onLeave('edit')}>{copy.edit}</Button>
          )}
          <Button className="w-full" variant="ghost" disabled={busy} onClick={() => onLeave('resume')}>{copy.resume}</Button>
        </div>
      </section>
    </main>
  );
}
