import { NextResponse } from 'next/server';

const copy = {
  en: ['Confirm your account', 'Open MaxVideoAI to finish signing in. On another device, open the app and sign in with your email and password.', 'Open MaxVideoAI', 'Sign in with email', 'This confirmation link is unavailable. Sign in or request a new confirmation email.'],
  fr: ['Confirmation du compte', 'Ouvrez MaxVideoAI pour terminer la connexion. Sur un autre appareil, ouvrez l’application et connectez-vous avec votre e-mail et votre mot de passe.', 'Ouvrir MaxVideoAI', 'Se connecter par e-mail', 'Ce lien de confirmation est indisponible. Connectez-vous ou demandez un nouvel e-mail de confirmation.'],
  es: ['Confirmación de cuenta', 'Abre MaxVideoAI para terminar de iniciar sesión. En otro dispositivo, abre la aplicación e inicia sesión con tu correo y contraseña.', 'Abrir MaxVideoAI', 'Iniciar sesión con correo', 'Este enlace de confirmación no está disponible. Inicia sesión o solicita un nuevo correo de confirmación.'],
};

// Never exchange a mobile challenge against web cookies. The verifier belongs to the device that started signup.
export function mobileSignupConfirmation(query: URLSearchParams, localeCookie?: string) {
  const preferred = query.get('lang') ?? localeCookie;
  const locale = preferred === 'fr' || preferred === 'es' ? preferred : 'en';
  const [title, instructions, open, signIn, invalid] = copy[locale];
  const token = query.get('code');
  const valid = token && /^[\w-]{8,160}$/.test(token) &&
    query.getAll('code').length === 1 && query.getAll('flow').length <= 1 &&
    !['error', 'error_code', 'error_description'].some((key) => query.has(key));
  const action = valid ? `<a class="primary" href="maxvideoai://auth/confirm?code=${encodeURIComponent(token)}">${open}</a>` : '';
  return new NextResponse(`<!doctype html><html lang="${locale}"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title} · MaxVideoAI</title><style>body{margin:0;background:#101213;color:#f5f3eb;font:17px/1.55 system-ui}
main{max-width:32rem;margin:12vh auto;padding:24px}h1{font-size:2rem;line-height:1.15}p{color:#b6bdb8}
a{display:inline-block;color:#dbf397;margin:.5rem 1rem .5rem 0}.primary{background:#dbf397;color:#151a10;padding:.7rem 1rem;text-decoration:none;border-radius:.7rem}</style>
<main><p>MaxVideoAI</p><h1>${title}</h1><p>${valid ? instructions : invalid}</p>${action}<a href="/login?mode=signin&amp;lang=${locale}">${signIn}</a></main></html>`, {
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer',
      'X-Robots-Tag': 'noindex, nofollow', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'" },
  });
}
