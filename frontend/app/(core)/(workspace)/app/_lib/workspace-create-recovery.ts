import { customerTariffRevision } from '@/lib/customer-tariff-revision';
import { getKnownGenerationFailureMessage } from '@/lib/generation-failure-messages';
import type { PreflightResponse } from '@/types/engines';
import type { LocalRender } from './render-persistence';

export type CreateFailure = { jobId: string; code: string | null; settled: boolean; beforeReservation?: true; requestUnconfirmed?: true };

/** Only a terminal server job from this editor. A disappearing card is never evidence of failure. */
export function readCreateFailure(localKey: string | null, render?: LocalRender): CreateFailure | null {
  if (!localKey || render?.localKey !== localKey || !render.jobId || render.jobId === localKey ||
    render.id !== render.jobId || render.iterationCount !== 1 || render.status !== 'failed' ||
    render.outputPreparationState || render.videoUrl || render.readyVideoUrl) return null;
  return {
    jobId: render.jobId, code: render.failureCode ?? null,
    settled: render.paymentStatus === 'refunded_wallet',
  };
}

/** Amount shown for the exact snapshot the existing runner will use. Never infer wallet coverage. */
export function readReviewQuote(quote: PreflightResponse | null, count: number) {
  const pricing = quote?.pricing;
  if (quote?.ok !== true || quote.error || !pricing || !Number.isSafeInteger(count) || count < 1 || count > 4 ||
    !Number.isSafeInteger(pricing.totalCents) || pricing.totalCents < 0 || quote.total !== pricing.totalCents ||
    pricing.currency !== quote.currency || !['USD', 'EUR'].includes(pricing.currency) ||
    (pricing.meta?.pricingMode === 'manual_tariff' && customerTariffRevision(pricing) === null)) return null;
  const cents = count * pricing.totalCents;
  const ttl = quote.ttlSec === undefined ? 60 : quote.ttlSec;
  if (!Number.isSafeInteger(cents) || !Number.isFinite(ttl) || ttl <= 0) return null;
  // The local confirmation window starts at the request, never extends a shorter provider TTL.
  return { cents, currency: pricing.currency, windowMs: Math.min(ttl, 60) * 1000 };
}

const copy = {
  en: {
    refresh: 'Update price',
    inputRejected: 'The media did not pass validation. This request did not use wallet credits.',
    uncertain: 'We could not verify the outcome of the previous request.',
    saved: 'Draft kept. Edit it if needed, then review the price.',
    declined: 'Request declined', details: 'Why it failed', service: 'Service error', unspecified: 'Reason unknown', image: 'Missing image',
    unknown: 'Generation failed. The reason could not be confirmed.',
    check: 'Check the previous transaction in your wallet before starting another generation.',
    blocked: 'Status unverified', review: 'Review price', title: 'Start a new generation?',
    loading: 'Updating the price for your current draft…',
    unavailable: 'We couldn’t verify the price. Return to your draft and check again.',
    expired: 'This price has expired. Return to your draft to check it again.',
    terms: 'Confirming uses wallet credits to generate from this draft. Results may vary.',
    quantity: 'Videos', total: 'Total', cancel: 'Back to draft', confirm: 'Confirm',
  },
  fr: {
    refresh: 'Actualiser le prix',
    inputRejected: 'Le média a été refusé lors de la validation. Cette demande n’a utilisé aucun crédit.',
    uncertain: 'L’issue de la demande précédente reste à vérifier.',
    saved: 'Brouillon conservé. Modifiez-le si besoin, puis vérifiez le prix.',
    declined: 'Demande refusée', details: 'Motif de l’échec', service: 'Erreur du service', unspecified: 'Motif inconnu', image: 'Image manquante',
    unknown: 'La génération a échoué. Le motif n’a pas pu être confirmé.',
    check: 'Vérifiez la transaction précédente dans votre portefeuille avant toute nouvelle génération.',
    blocked: 'Statut à vérifier', review: 'Revoir le prix', title: 'Lancer une nouvelle génération ?',
    loading: 'Actualisation du prix de votre brouillon…',
    unavailable: 'Prix impossible à vérifier. Revenez au brouillon pour le redemander.',
    expired: 'Ce prix a expiré. Revenez au brouillon pour l’actualiser.',
    terms: 'La génération utilisera votre brouillon actuel et les crédits de votre portefeuille. Le résultat peut varier.',
    quantity: 'Vidéos', total: 'Total', cancel: 'Retour au brouillon', confirm: 'Confirmer',
  },
  es: {
    refresh: 'Actualizar precio',
    inputRejected: 'El archivo no superó la validación. Esta solicitud no utilizó créditos.',
    uncertain: 'No pudimos verificar el resultado de la solicitud anterior.',
    saved: 'Conservas tu borrador. Edítalo si hace falta y revisa el precio.',
    declined: 'Solicitud rechazada', details: 'Motivo del fallo', service: 'Error del servicio', unspecified: 'Motivo desconocido', image: 'Falta una imagen',
    unknown: 'La generación falló. No se pudo confirmar el motivo.',
    check: 'Revisa la transacción anterior en tu billetera antes de iniciar otra generación.',
    blocked: 'Estado por verificar', review: 'Revisar precio', title: '¿Iniciar una nueva generación?',
    loading: 'Actualizando el precio de tu borrador…',
    unavailable: 'No se pudo verificar el precio. Vuelve al borrador para consultarlo de nuevo.',
    expired: 'Este precio ha caducado. Vuelve al borrador para actualizarlo.',
    terms: 'Al confirmar, usas créditos de tu billetera para generar a partir de este borrador. El resultado puede variar.',
    quantity: 'Vídeos', total: 'Total', cancel: 'Volver al borrador', confirm: 'Confirmar',
  },
};

export function createRecoveryCopy(locale: string) {
  return locale.startsWith('fr') ? copy.fr : locale.startsWith('es') ? copy.es : copy.en;
}

export function recoveryReason(code: string | null, locale: string) {
  return getKnownGenerationFailureMessage({ failureCode: code, locale }) ?? createRecoveryCopy(locale).unknown;
}
