import { customerTariffRevision } from '@/lib/customer-tariff-revision';
import { getKnownGenerationFailureMessage } from '@/lib/generation-failure-messages';
import { CONTENT_POLICY_VIOLATION } from '@/lib/video-failure-codes';
import type { VideoGroup } from '@/types/video-groups';
import type { PreflightResponse } from '@/types/engines';
import type { LocalRender } from './render-persistence';

export type CreateFailure = { jobId: string; code: string | null; settled: boolean; paidWallet?: true; beforeReservation?: true; requestUnconfirmed?: true };

/** Only a terminal server job from this editor. A disappearing card is never evidence of failure. */
export function readCreateFailure(localKey: string | null, render?: LocalRender): CreateFailure | null {
  if (!localKey || render?.localKey !== localKey || !render.jobId || render.jobId === localKey ||
    render.id !== render.jobId || render.iterationCount !== 1 || render.status !== 'failed' ||
    render.outputPreparationState || render.videoUrl || render.readyVideoUrl) return null;
  return {
    jobId: render.jobId, code: render.failureCode ?? null,
    settled: render.paymentStatus === 'refunded_wallet',
    ...(render.paymentStatus === 'paid_wallet' ? { paidWallet: true as const } : {}),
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
    refunded: 'Credits refunded', notCharged: 'No credits charged', saved: 'Your draft is still here.',
    kept: 'Draft kept', paused: 'You can’t retry yet.',
    refundPending: 'Your refund hasn’t been confirmed. You can’t retry yet.',
    safety: 'The model declined this request during safety checks.',
    unknown: 'Generation failed. The reason could not be confirmed.',
    review: 'Review price', title: 'Start a new generation?',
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
    refunded: 'Crédits remboursés', notCharged: 'Aucun crédit débité', saved: 'Votre brouillon est conservé.',
    kept: 'Brouillon conservé', paused: 'La relance est suspendue.',
    refundPending: 'Le remboursement n’est pas encore confirmé. La relance est suspendue.',
    safety: 'Le modèle a refusé cette demande lors des contrôles de sécurité.',
    unknown: 'La génération a échoué. Le motif n’a pas pu être confirmé.',
    review: 'Revoir le prix', title: 'Lancer une nouvelle génération ?',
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
    refunded: 'Créditos reembolsados', notCharged: 'No se descontaron créditos', saved: 'Tu borrador sigue aquí.',
    kept: 'Borrador conservado', paused: 'Por ahora no puedes volver a intentarlo.',
    refundPending: 'El reembolso aún no está confirmado. Por ahora no puedes volver a intentarlo.',
    safety: 'El modelo rechazó esta solicitud durante los controles de seguridad.',
    unknown: 'La generación falló. No se pudo confirmar el motivo.',
    review: 'Revisar precio', title: '¿Iniciar una nueva generación?',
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

/** Keep the full explanation in the disclosure. Never relabel another take or history item. */
export function recoveryPreview(group: VideoGroup | null, failure: CreateFailure | null, locale: string) {
  if (!failure || group?.status !== 'error' || group.layout !== 'x1' || group.items.length !== 1 ||
    group.items[0]?.jobId !== failure.jobId ||
    (failure.code !== CONTENT_POLICY_VIOLATION && failure.code !== 'moderation')) return group;
  return { ...group, errorMsg: createRecoveryCopy(locale).safety };
}
