'use client';

import { useCallback, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Button } from '@/components/ui/Button';
import { TurnstileChallenge } from '@/components/ui/TurnstileChallenge';

const messages = {
  en: {
    verify: 'Complete the security check, then send your message again.',
    unavailable: 'Verification is unavailable. Try again or use the email address below.',
    limited: 'Too many attempts. Try again in a few minutes or use the email address below.',
    sending: 'Sending…',
    noScript: 'Enable JavaScript for verification or use the email address below.',
  },
  fr: {
    verify: 'Terminez la vérification de sécurité, puis renvoyez votre message.',
    unavailable: 'Vérification indisponible. Réessayez ou écrivez-nous à l’adresse ci-dessous.',
    limited: 'Trop de tentatives. Réessayez dans quelques minutes ou écrivez-nous à l’adresse ci-dessous.',
    sending: 'Envoi en cours…',
    noScript: 'Activez JavaScript pour la vérification ou écrivez-nous à l’adresse ci-dessous.',
  },
  es: {
    verify: 'Completa la verificación de seguridad y vuelve a enviar tu mensaje.',
    unavailable: 'La verificación no está disponible. Inténtalo de nuevo o usa el correo de abajo.',
    limited: 'Demasiados intentos. Espera unos minutos o usa el correo de abajo.',
    sending: 'Enviando…',
    noScript: 'Activa JavaScript para la verificación o usa el correo de abajo.',
  },
};

export function ContactForm({ children, siteKey, locale, title, submit, sendError, success }: {
  children: ReactNode;
  siteKey: string;
  locale: string;
  title: string;
  submit: string;
  sendError: string;
  success: string;
}) {
  const copy = messages[locale === 'fr' || locale === 'es' ? locale : 'en'];
  const [started, setStarted] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const [generation, setGeneration] = useState(0);
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const busy = useRef(false);
  const onError = useCallback(() => setToken(null), []);

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current) return;
    if (!token) {
      setStarted(true);
      setError(copy.verify);
      return;
    }
    const form = event.currentTarget;
    const body = new FormData(form);
    body.set('cf-turnstile-response', token);
    busy.current = true;
    setSending(true);
    setError('');
    try {
      const response = await fetch('/api/contact', {
        method: 'POST', headers: { Accept: 'application/json' }, body, redirect: 'error',
      });
      const result = await response.json().catch(() => null);
      if (response.ok && result?.ok === true) {
        form.reset();
        setSent(true);
        setStarted(false);
      } else {
        setError(response.status === 429 ? copy.limited
          : result?.error === 'verification_required' ? copy.verify
          : result?.error === 'verification_unavailable' ? copy.unavailable : sendError);
      }
    } catch {
      setError(sendError);
    } finally {
      busy.current = false;
      setSending(false);
      setToken(null);
      setGeneration(value => value + 1);
    }
  }

  return (
    <form className="stack-gap" method="post" action="/api/contact" aria-label={title}
      onFocus={() => setStarted(true)} onInput={() => { setStarted(true); setSent(false); }} onSubmit={send}>
      <fieldset disabled={sending} className="stack-gap min-w-0">
        {children}
      </fieldset>
      <noscript>{copy.noScript}</noscript>
      {!siteKey ? <p role="alert">{copy.unavailable}</p> : started ? (
        <TurnstileChallenge siteKey={siteKey} action="contact" locale={locale}
          resetGeneration={generation} onToken={setToken} onError={onError} />
      ) : null}
      {error ? <p role="alert" className="text-sm text-[var(--error)]">{error}</p> : null}
      {sent ? <p role="status" className="text-sm text-[var(--success)]">{success}</p> : null}
      <Button type="submit" className="shadow-card" disabled={sending || !token}>
        {sending ? copy.sending : submit}
      </Button>
    </form>
  );
}
