const copy = {
  en: {
    pending: 'During busy periods, images can wait up to 90 seconds before generation starts. You won’t be charged if the queue expires.',
    undelivered: 'No image was delivered.',
    full: 'The image queue is full. This request was cancelled before payment. Try again in a minute.',
    busy: 'The image model is temporarily busy. Wait a minute before trying again.',
    refunded: 'The amount was returned to your wallet.',
    checking: 'We could not confirm the refund. Check your wallet or contact support with the request ID before trying again.',
    uncertain: 'We could not confirm the image result. Do not submit it again. Contact support with the request ID.',
  },
  fr: {
    pending: 'En cas d’affluence, une image peut attendre jusqu’à 90 secondes avant le lancement. Si ce délai expire, aucun montant ne sera débité.',
    undelivered: 'Aucune image n’a été livrée.',
    full: 'La file d’attente est pleine. Cette demande a été annulée sans débit. Réessayez dans une minute.',
    busy: 'Le modèle d’image est temporairement surchargé. Attendez une minute avant de réessayer.',
    refunded: 'Le montant a été recrédité sur votre portefeuille.',
    checking: 'Le remboursement reste à confirmer. Vérifiez votre portefeuille ou contactez le support avec l’identifiant de la demande avant de réessayer.',
    uncertain: 'Le résultat de l’image reste à confirmer. Ne relancez pas la génération. Communiquez cet identifiant au support.',
  },
  es: {
    pending: 'Si hay mucha demanda, las imágenes pueden esperar hasta 90 segundos antes de empezar. Si se agota el tiempo de espera, no se hará ningún cargo.',
    undelivered: 'No se entregó ninguna imagen.',
    full: 'La cola de imágenes está llena. Se canceló esta solicitud sin hacer ningún cargo. Vuelve a intentarlo en un minuto.',
    busy: 'El modelo de imagen está temporalmente saturado. Espera un minuto antes de volver a intentarlo.',
    refunded: 'El monto se ha devuelto a tu billetera.',
    checking: 'No pudimos confirmar el reembolso. Revisa tu billetera o contacta con soporte con el identificador de la solicitud antes de volver a intentarlo.',
    uncertain: 'No pudimos confirmar el resultado de la imagen. No repitas la solicitud. Contacta con soporte con este identificador.',
  },
};

export function imageQueueCopy(locale = 'en') {
  return copy[locale.startsWith('fr') ? 'fr' : locale.startsWith('es') ? 'es' : 'en'];
}

export const VERTEX_IMAGE_UNCERTAIN = 'The image request outcome is uncertain. Keep this job ID for support; do not resubmit.';

export function imageQueueFailure(message?: string | null, locale?: string): string | null {
  const local = imageQueueCopy(locale);
  const en = copy.en;
  switch (message?.trim()) {
    case en.undelivered: return local.undelivered;
    case en.full: return local.full;
    case 'Google Vertex image request failed (429).':
    case en.busy: return local.busy;
    case en.checking: return local.checking;
    case VERTEX_IMAGE_UNCERTAIN: return local.uncertain;
    case en.busy + ' ' + en.refunded: return local.busy + ' ' + local.refunded;
    default: return null;
  }
}
