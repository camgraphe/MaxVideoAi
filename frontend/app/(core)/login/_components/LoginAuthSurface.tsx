'use client';

import type { FormEvent, Ref } from 'react';
import clsx from 'clsx';
import { CheckCircle2, LoaderCircle } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import type { AuthCopy, AuthMode } from '../_lib/login-copy';
import type { LoginContinuation } from '../_lib/login-continuation';
import { formatTemplate } from '../_lib/login-helpers';
import type { AuthFieldErrors, AuthFieldName } from '../_lib/login-validation';
import type { McpConfirmation } from '../_hooks/useMcpConfirmation';
import { McpEmailConfirmation } from './McpEmailConfirmation.client';
import { LoginPasswordField } from './LoginPasswordField';

type SignupSuggestion = { email: string; password: string };

type LoginAuthSurfaceProps = {
  authCopy: AuthCopy;
  mode: AuthMode;
  effectiveMode: Exclude<AuthMode, 'reset'>;
  email: string;
  password: string;
  confirm: string;
  continuation: LoginContinuation | null;
  isMcpStaging: boolean;
  status: string | null;
  statusTone: 'info' | 'success';
  error: string | null;
  fieldErrors: AuthFieldErrors;
  formAttention: boolean;
  signupSuggestion: SignupSuggestion | null;
  unconfirmedEmail: string | null;
  mcpConfirmation: McpConfirmation | null;
  resendSeconds: number;
  onLeaveConfirmation: (action: 'edit' | 'resume') => void;
  isConfirmationResending: boolean;
  isGoogleOAuthStarting: boolean;
  isResetSending: boolean;
  isAuthReady?: boolean;
  isPasswordSubmitting?: boolean;
  acceptTerms: boolean;
  ageConfirmed: boolean;
  marketingOptIn: boolean;
  legalMinAge: number;
  emailRef: Ref<HTMLInputElement>;
  passwordRef: Ref<HTMLInputElement>;
  confirmRef: Ref<HTMLInputElement>;
  termsRef: Ref<HTMLInputElement>;
  ageRef: Ref<HTMLInputElement>;
  onBack: () => void;
  onModeChange: (mode: AuthMode) => void;
  onGoogleSignIn: () => void | Promise<void>;
  onSignInSubmit: (event: FormEvent<HTMLFormElement>) => void | Promise<void>;
  onResendConfirmation: () => void | Promise<void>;
  onSignUpSubmit: (event: FormEvent<HTMLFormElement>) => void | Promise<void>;
  onResetSubmit: (event: FormEvent<HTMLFormElement>) => void | Promise<void>;
  onEmailChange: (value: string) => void;
  onPasswordChange: (value: string) => void;
  onConfirmChange: (value: string) => void;
  onSyncInputState: () => void;
  onAcceptTermsChange: (checked: boolean) => void;
  onAgeConfirmedChange: (checked: boolean) => void;
  onMarketingOptInChange: (checked: boolean) => void;
  onAcceptSignupSuggestion: () => void;
  onClearSignupSuggestion: () => void;
};

function GoogleIcon() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 20 20"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      <path d="M19.6 10.2301C19.6 9.55008 19.54 8.90008 19.43 8.28008H10V12.0401H15.42C15.18 13.2901 14.5 14.3301 13.46 15.0301V17.5401H16.7C18.64 15.7401 19.6 13.2101 19.6 10.2301Z" fill="#4285F4" />
      <path d="M10 20.0001C12.7 20.0001 14.97 19.1001 16.7 17.5401L13.46 15.0301C12.53 15.6501 11.37 16.0301 10 16.0301C7.39502 16.0301 5.19502 14.2201 4.40502 11.8201H1.06006V14.4101C2.78006 17.6401 6.11006 20.0001 10 20.0001Z" fill="#34A853" />
      <path d="M4.405 11.8201C4.205 11.2001 4.09 10.5401 4.09 9.86008C4.09 9.18008 4.205 8.52008 4.405 7.90008V5.31006H1.06C0.38 6.68006 0 8.24008 0 9.86008C0 11.4801 0.38 13.0401 1.06 14.4101L4.405 11.8201Z" fill="#FBBC05" />
      <path d="M10 3.98005C11.57 3.98005 12.97 4.52005 14.07 5.56005L16.78 2.85005C14.97 1.16005 12.7 0.200043 10 0.200043C6.11006 0.200043 2.78006 2.56005 1.06006 5.79005L4.40506 8.38005C5.19506 5.98005 7.39506 3.98005 10 3.98005Z" fill="#EA4335" />
    </svg>
  );
}

export function LoginAuthSurface({
  authCopy,
  mode,
  effectiveMode,
  email,
  password,
  confirm,
  continuation,
  isMcpStaging,
  status,
  statusTone,
  error,
  fieldErrors,
  formAttention,
  signupSuggestion,
  unconfirmedEmail,
  mcpConfirmation,
  resendSeconds,
  onLeaveConfirmation,
  isConfirmationResending,
  isGoogleOAuthStarting,
  isResetSending,
  isAuthReady = true,
  isPasswordSubmitting = false,
  acceptTerms,
  ageConfirmed,
  marketingOptIn,
  legalMinAge,
  emailRef,
  passwordRef,
  confirmRef,
  termsRef,
  ageRef,
  onBack,
  onModeChange,
  onGoogleSignIn,
  onSignInSubmit,
  onResendConfirmation,
  onSignUpSubmit,
  onResetSubmit,
  onEmailChange,
  onPasswordChange,
  onConfirmChange,
  onSyncInputState,
  onAcceptTermsChange,
  onAgeConfirmedChange,
  onMarketingOptInChange,
  onAcceptSignupSuggestion,
  onClearSignupSuggestion,
}: LoginAuthSurfaceProps) {
  const fieldError = (field: AuthFieldName) => {
    const code = fieldErrors[field];
    return code ? authCopy.validation[code] : undefined;
  };
  const emailError = fieldError('email');
  const passwordError = fieldError('password');
  const confirmError = fieldError('confirm');
  const termsError = fieldError('acceptTerms');
  const ageError = fieldError('ageConfirmed');

  const stagingWarning = isMcpStaging && continuation?.kind === 'mcp' ? (
    <div role="alert" className="rounded-input border border-border bg-bg px-3 py-2.5 text-sm text-text-primary">
      <p className="font-medium">{authCopy.mcpStaging.title}</p>
      <p className="mt-1 text-text-secondary">{authCopy.mcpStaging.body}</p>
      <a href="https://maxvideoai.com/mcp" className="mt-2 inline-block underline underline-offset-4">{authCopy.mcpStaging.action}</a>
    </div>
  ) : null;
  if (mcpConfirmation && continuation?.kind === 'mcp') {
    return (
      <McpEmailConfirmation
        authCopy={authCopy} screen={mcpConfirmation} email={email} emailRef={emailRef}
        emailError={emailError} onEmailChange={onEmailChange} busy={isConfirmationResending}
        seconds={resendSeconds} status={status} error={error}
        onResend={onResendConfirmation} onLeave={onLeaveConfirmation}
      >
        {stagingWarning}
      </McpEmailConfirmation>
    );
  }

  let heading = authCopy.modes[mode];
  if (continuation?.kind === 'mcp') {
    if (mode === 'signin') heading = { title: continuation.title, description: continuation.body };
    if (mode === 'signup') {
      heading = { title: authCopy.mcpConfirmation.signupTitle, description: authCopy.mcpConfirmation.signupBody };
    }
  }

  const renderTermsStatement = () => (
    <span className={clsx(Boolean(termsError) && 'text-state-warning')}>
      {authCopy.terms.prefix}
      <a href="/legal/terms" target="_blank" rel="noopener noreferrer" className="text-brand underline">
        {authCopy.terms.termsLabel}
      </a>
      {authCopy.terms.infix}
      <a href="/legal/privacy" target="_blank" rel="noopener noreferrer" className="text-brand underline">
        {authCopy.terms.privacyLabel}
      </a>
      {authCopy.terms.suffix}
    </span>
  );

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-bg p-4 sm:p-6">
      <div className="mb-3 w-full max-w-md sm:mb-6">
        <Button type="button" onClick={onBack} variant="ghost" size="sm" className="gap-2">
          <span aria-hidden>←</span>
          <span>{authCopy.back}</span>
        </Button>
      </div>
      <div className="w-full max-w-md space-y-4 rounded-card border border-border bg-surface p-4 shadow-card sm:space-y-6 sm:p-6">
        <header className="space-y-3">
          <div>
            <h1 className="text-lg font-semibold text-text-primary">{heading.title}</h1>
            <p className="text-sm text-text-secondary">{heading.description}</p>
          </div>

          {stagingWarning}

          {mode !== 'reset' && continuation && continuation.kind !== 'mcp' ? (
            <div className="flex items-start gap-2.5 rounded-input border border-border bg-bg px-3 py-2.5">
              <CheckCircle2 aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-brand" strokeWidth={1.75} />
              <div>
                <p className="text-sm font-medium text-text-primary">{continuation.title}</p>
                <p className="mt-0.5 text-xs leading-5 text-text-secondary">{continuation.body}</p>
              </div>
            </div>
          ) : null}

          {mode !== 'reset' && (
            <div
              role="group"
              aria-label={authCopy.modeGroup}
              className="flex items-center gap-2 rounded-pill bg-bg p-1 text-sm font-medium"
            >
              <Button
                type="button"
                variant={effectiveMode === 'signin' ? 'primary' : 'ghost'}
                size="sm"
                aria-pressed={effectiveMode === 'signin'}
                disabled={isPasswordSubmitting || isConfirmationResending}
                onClick={() => onModeChange('signin')}
                className={clsx(
                  'min-h-11 flex-1 rounded-pill px-3 py-2',
                  effectiveMode === 'signin' ? 'shadow-card' : 'hover:bg-surface'
                )}
              >
                {authCopy.tabs.signin}
              </Button>
              <Button
                type="button"
                variant={effectiveMode === 'signup' ? 'primary' : 'ghost'}
                size="sm"
                aria-pressed={effectiveMode === 'signup'}
                disabled={isPasswordSubmitting || isConfirmationResending}
                onClick={() => onModeChange('signup')}
                className={clsx(
                  'min-h-11 flex-1 rounded-pill px-3 py-2',
                  effectiveMode === 'signup' ? 'shadow-card' : 'hover:bg-surface'
                )}
              >
                {authCopy.tabs.signup}
              </Button>
            </div>
          )}
        </header>

        {mode !== 'reset' ? (
          <>
            <Button
              type="button"
              onClick={onGoogleSignIn}
              variant="outline"
              disabled={!isAuthReady || isGoogleOAuthStarting || isPasswordSubmitting || isConfirmationResending}
              aria-busy={isGoogleOAuthStarting}
              className="w-full justify-center gap-2 font-medium"
            >
              <span aria-hidden className="inline-flex h-5 w-5 items-center justify-center">
                <GoogleIcon />
              </span>
              {authCopy.google}
            </Button>
            <div className="flex items-center gap-2 text-[11px] uppercase tracking-wide text-text-muted">
              <span className="h-px flex-1 bg-border" aria-hidden />
              <span>{authCopy.divider}</span>
              <span className="h-px flex-1 bg-border" aria-hidden />
            </div>
            <form
              method="post"
              noValidate
              onSubmit={mode === 'signin' ? onSignInSubmit : onSignUpSubmit}
              className="stack-gap-sm"
            >
              <div className="block text-sm">
                <label htmlFor="auth-email" className="mb-1 block text-text-secondary">
                  {authCopy.fields.email}
                </label>
                <Input
                  id="auth-email"
                  type="email"
                  required
                  disabled={isPasswordSubmitting || isConfirmationResending}
                  ref={emailRef}
                  name="email"
                  value={email}
                  onChange={(e) => onEmailChange(e.target.value)}
                  onFocus={onSyncInputState}
                  className="min-h-11"
                  placeholder={authCopy.placeholders.email}
                  autoComplete="email"
                  aria-invalid={Boolean(emailError)}
                  aria-describedby={emailError ? 'auth-email-error' : undefined}
                />
                {emailError ? (
                  <p id="auth-email-error" className="mt-1 text-xs text-state-warning">
                    {emailError}
                  </p>
                ) : null}
              </div>
              <LoginPasswordField
                authCopy={authCopy}
                inputId="auth-password"
                errorId="auth-password-error"
                errorMessage={passwordError}
                label={authCopy.fields.password}
                ref={passwordRef}
                name="password"
                required
                disabled={isPasswordSubmitting || isConfirmationResending}
                value={password}
                onChange={(event) => onPasswordChange(event.target.value)}
                onFocus={onSyncInputState}
                placeholder={
                  mode === 'signup'
                    ? authCopy.placeholders.passwordNew
                    : authCopy.placeholders.password
                }
                autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
              />
              {mode === 'signup' && (
                <LoginPasswordField
                  authCopy={authCopy}
                  inputId="auth-confirm"
                  errorId="auth-confirm-error"
                  errorMessage={confirmError}
                  label={authCopy.fields.confirmPassword}
                  ref={confirmRef}
                  name="confirm-password"
                  required
                  disabled={isPasswordSubmitting || isConfirmationResending}
                  value={confirm}
                  onChange={(event) => onConfirmChange(event.target.value)}
                  placeholder={authCopy.placeholders.passwordNew}
                  autoComplete="new-password"
                />
              )}
              {mode === 'signup' && (
                <div className="stack-gap-sm rounded-card bg-bg p-3 text-sm text-text-secondary">
                  <label className="flex items-start gap-2">
                    <input
                      type="checkbox"
                      ref={termsRef}
                      checked={acceptTerms}
                      onChange={(event) => onAcceptTermsChange(event.target.checked)}
                      className={clsx(
                        'mt-1 h-4 w-4 rounded border-border text-brand focus:ring-ring',
                        termsError && 'border-state-warning text-state-warning focus:ring-state-warning'
                      )}
                      aria-invalid={Boolean(termsError)}
                      aria-describedby={termsError ? 'auth-terms-error' : undefined}
                      required
                    />
                    <span className={clsx(termsError && 'text-state-warning')}>
                      {renderTermsStatement()}
                    </span>
                  </label>
                  {termsError ? (
                    <p id="auth-terms-error" className="pl-6 text-xs text-state-warning">
                      {termsError}
                    </p>
                  ) : null}
                  <label className="flex items-start gap-2">
                    <input
                      type="checkbox"
                      ref={ageRef}
                      checked={ageConfirmed}
                      onChange={(event) => onAgeConfirmedChange(event.target.checked)}
                      className={clsx(
                        'mt-1 h-4 w-4 rounded border-border text-brand focus:ring-ring',
                        ageError && 'border-state-warning text-state-warning focus:ring-state-warning'
                      )}
                      aria-invalid={Boolean(ageError)}
                      aria-describedby={ageError ? 'auth-age-error' : undefined}
                      required
                    />
                    <span>{formatTemplate(authCopy.terms.age, { age: String(legalMinAge) })}</span>
                  </label>
                  {ageError ? (
                    <p id="auth-age-error" className="pl-6 text-xs text-state-warning">
                      {ageError}
                    </p>
                  ) : null}
                  <label className="flex items-start gap-2">
                    <input
                      type="checkbox"
                      checked={marketingOptIn}
                      onChange={(event) => onMarketingOptInChange(event.target.checked)}
                      className="mt-1 h-4 w-4 rounded border-border text-brand focus:ring-ring"
                    />
                    <span>{authCopy.terms.marketing}</span>
                  </label>
                </div>
              )}

              <Button
                type="submit"
                disabled={!isAuthReady || isPasswordSubmitting || isConfirmationResending}
                aria-busy={isPasswordSubmitting}
                variant={mode === 'signup' ? 'primary' : 'outline'}
                className="w-full"
              >
                {mode === 'signin' ? authCopy.actions.signin : authCopy.actions.signup}
              </Button>
            </form>

            {mode === 'signin' ? (
              <div className="flex flex-col gap-2 text-xs">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={isPasswordSubmitting || isConfirmationResending}
                  onClick={() => onModeChange('reset')}
                  className="self-start text-brand hover:text-brandHover"
                >
                  {authCopy.forgotPassword}
                </Button>
              </div>
            ) : null}
          </>
        ) : (
          <form method="post" noValidate onSubmit={onResetSubmit} className="stack-gap-sm">
            <div className="block text-sm">
              <label htmlFor="reset-email" className="mb-1 block text-text-secondary">
                {authCopy.fields.email}
              </label>
              <Input
                id="reset-email"
                type="email"
                required
                ref={emailRef}
                name="email"
                value={email}
                onChange={(e) => onEmailChange(e.target.value)}
                onFocus={onSyncInputState}
                className="min-h-11"
                placeholder={authCopy.placeholders.email}
                autoComplete="email"
                aria-invalid={Boolean(emailError)}
                aria-describedby={emailError ? 'reset-email-error' : undefined}
              />
              {emailError ? (
                <p id="reset-email-error" className="mt-1 text-xs text-state-warning">
                  {emailError}
                </p>
              ) : null}
            </div>
            <div className="flex justify-between text-xs">
              <Button type="button" variant="ghost" size="sm" onClick={() => onModeChange('signin')}>
                {authCopy.links.backToSignIn}
              </Button>
            </div>
            <Button type="submit" variant="outline" className="w-full gap-2" disabled={!isAuthReady || isResetSending || isPasswordSubmitting} aria-busy={isResetSending}>
              {isResetSending ? <><LoaderCircle aria-hidden="true" className="h-4 w-4 animate-spin motion-reduce:animate-none" />{authCopy.feedback.sendingReset}</> : authCopy.actions.reset}
            </Button>
          </form>
        )}

        <p role="alert" className="sr-only">
          {formAttention ? authCopy.validation.formAttention : ''}
        </p>

        {status && !(mode === 'reset' && isResetSending) && (
          <div
            role="status"
            className={mode === 'reset' ? 'text-sm leading-6 text-text-secondary' : clsx(
              'rounded-card border px-3 py-3 text-sm font-medium',
              statusTone === 'success'
                ? 'border-brand bg-surface-2 text-brand'
                : 'border-border bg-bg text-text-secondary'
            )}
          >
            {status}
          </div>
        )}
        {mode === 'signin' && signupSuggestion && (
          <div className="rounded-card border border-dashed border-border bg-surface-glass-75 px-3 py-3 text-xs text-text-secondary">
            <p className="text-sm font-semibold text-text-primary">
              {authCopy.signupSuggestion.title}
            </p>
            <p className="mt-1">
              {formatTemplate(authCopy.signupSuggestion.body, { email: signupSuggestion.email })}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button type="button" size="sm" onClick={onAcceptSignupSuggestion}>
                {authCopy.signupSuggestion.accept}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onClearSignupSuggestion}
              >
                {authCopy.signupSuggestion.decline}
              </Button>
            </div>
          </div>
        )}
        {error && (
          <p role="alert" className="text-xs text-state-warning">
            {error}
          </p>
        )}
        {mode === 'signin' && unconfirmedEmail && (
          <Button type="button" variant="outline" size="sm" data-testid="resend-confirmation" onClick={onResendConfirmation} disabled={isConfirmationResending || isPasswordSubmitting} aria-busy={isConfirmationResending}>
            {isConfirmationResending ? authCopy.feedback.sendingConfirmation : authCopy.feedback.resendConfirmation}
          </Button>
        )}
      </div>
    </main>
  );
}
