import { NextRequest, NextResponse } from 'next/server';
import { beginContactAttempt, verifyContactToken } from '@/server/contact-protection';
import { z } from 'zod';
import { postSlackMessage } from '@/server/slack';
import { getDefaultFromAddress, getMailer } from '@/server/mailer';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export function GET() {
  return NextResponse.json({ ok: false, error: 'method_not_allowed' }, { status: 405 });
}

export function HEAD() {
  return new Response(null, { status: 405 });
}

export function OPTIONS() {
  return new Response(null, { status: 204 });
}

const contactSchema = z.object({
  name: z.string().trim().min(1).max(120),
  email: z.string().trim().email().max(200),
  topic: z
    .string()
    .trim()
    .max(120)
    .transform((value) => (value === '' ? undefined : value))
    .optional(),
  message: z.string().trim().min(5).max(2000),
  locale: z
    .string()
    .trim()
    .max(12)
    .transform((value) => (value === '' ? undefined : value))
    .optional(),
});

async function parseBody(req: NextRequest) {
  const contentType = req.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    const raw = await req.json();
    return typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};
  }
  const form = await req.formData();
  const entries: Record<string, string> = {};
  form.forEach((value, key) => {
    if (typeof value === 'string') {
      entries[key] = value;
    }
  });
  return entries;
}

function wantsJson(req: NextRequest) {
  const accept = req.headers.get('accept') || '';
  return accept.includes('application/json') || accept.includes('text/json');
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeRedirectUrl(req: NextRequest, locale?: string | null, success = true, errorCode?: string): string {
  const defaultPath = locale === 'fr' || locale === 'es' ? `/${locale}/contact` : '/contact';
  // Prefer referer if it is same-origin and points to contact.
  const referer = req.headers.get('referer');
  if (referer) {
    try {
      const url = new URL(referer);
      const pathMatches = /^\/(?:(?:fr|es)\/)?contact\/?$/.test(url.pathname);
      if (url.origin === req.nextUrl.origin && pathMatches) {
        url.searchParams.delete('submitted');
        url.searchParams.delete('error');
        url.searchParams.delete('error_code');
        url.searchParams.set(success ? 'submitted' : 'error', '1');
        if (!success && errorCode) {
          url.searchParams.set('error_code', errorCode);
        }
        return url.toString();
      }
    } catch {
      // ignore malformed referer
    }
  }
  const url = new URL(defaultPath, req.nextUrl.origin);
  url.searchParams.set(success ? 'submitted' : 'error', '1');
  if (!success && errorCode) {
    url.searchParams.set('error_code', errorCode);
  }
  return url.toString();
}

export async function POST(req: NextRequest) {
  const failure = (reason: { error: string; status: number; retryAfter?: number }, locale?: string) => {
    const response = wantsJson(req)
      ? NextResponse.json({ ok: false, error: reason.error }, { status: reason.status })
      : NextResponse.redirect(safeRedirectUrl(req, locale, false, reason.error), 303);
    response.headers.set('Cache-Control', 'no-store');
    if (reason.retryAfter) response.headers.set('Retry-After', String(reason.retryAfter));
    return response;
  };
  const attempt = await beginContactAttempt(req.headers);
  if ('error' in attempt) return failure(attempt);

  let parsed: Record<string, unknown>;
  try {
    parsed = await parseBody(req);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to parse request body';
    return wantsJson(req)
      ? NextResponse.json({ ok: false, error: 'invalid_body', detail: message }, { status: 400 })
      : NextResponse.redirect(safeRedirectUrl(req, null, false, 'invalid_body'), 303);
  }

  const result = contactSchema.safeParse(parsed);
  if (!result.success) {
    console.warn('[contact] invalid_input', result.error.flatten());
    return wantsJson(req)
      ? NextResponse.json({ ok: false, error: 'invalid_input', detail: result.error.flatten() }, { status: 400 })
      : NextResponse.redirect(safeRedirectUrl(req, (parsed.locale as string) || null, false, 'invalid_input'), 303);
  }

  const { name, email, topic, message, locale } = result.data;

  const verification = await verifyContactToken(parsed['cf-turnstile-response'], req.nextUrl.hostname, attempt);
  if (verification) return failure(verification, locale);

  const contactRecipient = (process.env.CONTACT_RECIPIENT_EMAIL ?? '').trim();
  const mailer = getMailer();
  if (!contactRecipient || !mailer) {
    const reason = !contactRecipient ? 'missing_contact_recipient' : 'mailer_not_configured';
    console.warn('[contact] unable to send email', {
      reason,
      contactRecipientPresent: Boolean(contactRecipient),
      mailerConfigured: Boolean(mailer),
    });
    return wantsJson(req)
      ? NextResponse.json({ ok: false, error: reason }, { status: 500 })
      : NextResponse.redirect(safeRedirectUrl(req, locale, false, reason), 303);
  }

  const from = getDefaultFromAddress() || 'no-reply@maxvideoai.com';
  const subject = 'New contact form message';
  const htmlName = escapeHtml(name);
  const htmlEmail = escapeHtml(email);
  const htmlTopic = escapeHtml(topic || 'n/a');
  const htmlLocale = escapeHtml(locale || 'unknown');
  const htmlMessage = escapeHtml(message);
  const lines = [
    `Name: ${name}`,
    `Email: ${email}`,
    `Topic: ${topic || 'n/a'}`,
    `Locale: ${locale || 'unknown'}`,
    '',
    'Message:',
    message,
  ];

  try {
    await mailer.sendMail({
      to: contactRecipient,
      from,
      sender: from,
      envelope: { from, to: contactRecipient },
      replyTo: email,
      subject,
      text: lines.join('\n'),
      html: `<p><strong>Name:</strong> ${htmlName}</p>
<p><strong>Email:</strong> ${htmlEmail}</p>
<p><strong>Topic:</strong> ${htmlTopic}</p>
<p><strong>Locale:</strong> ${htmlLocale}</p>
<p><strong>Message:</strong></p>
<pre style="white-space:pre-wrap;">${htmlMessage}</pre>`,
    });
  } catch (error) {
    console.warn('[contact] failed to send email', error instanceof Error ? error.message : error);
    return wantsJson(req)
      ? NextResponse.json({ ok: false, error: 'send_failed' }, { status: 500 })
      : NextResponse.redirect(safeRedirectUrl(req, locale, false, 'send_failed'), 303);
  }

  // Slack is optional; failure should not block the form.
  void postSlackMessage('Contact form submission', {
    name,
    email,
    topic: topic || 'not specified',
    message,
    locale: locale || 'unknown',
    userAgent: req.headers.get('user-agent') || 'n/a',
  }).catch((error) => {
    console.warn('[contact] failed to post slack message', error instanceof Error ? error.message : error);
  });

  if (wantsJson(req)) {
    return NextResponse.json({ ok: true });
  }

  return NextResponse.redirect(safeRedirectUrl(req, locale, true), 303);
}
