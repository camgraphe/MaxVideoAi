const en = {
  eyebrow: 'MaxVideoAI connection',
  title: 'Authorize this AI assistant?',
  description:
    'The connected assistant will use MaxVideoAI only through the permissions shown below. Generations will require a separate price confirmation.',
  afterApproval: 'After approval, return to your assistant and send your first request. You can start with “I’d like a Reel to introduce what I do.”',
  permissionsTitle: 'Requested identity permissions',
  redirectLabel: 'Return address',
  termsLabel: 'Terms of Service',
  approve: 'Approve connection',
  deny: 'Deny',
  invalidTitle: 'Invalid authorization request',
  invalidDescription: 'Return to your AI assistant and start the MaxVideoAI connection again.',
} as const;

const fr: Record<keyof typeof en, string> = {
  eyebrow: 'Connexion à MaxVideoAI',
  title: 'Autoriser cet assistant IA ?',
  description: 'L’assistant utilisera les autorisations indiquées ci-dessous. Chaque génération nécessite une confirmation séparée de son prix.',
  afterApproval: 'Après avoir autorisé la connexion, revenez dans votre assistant et envoyez votre première demande. Par exemple : « J’aimerais un Reel pour présenter mon activité. »',
  permissionsTitle: 'Autorisations d’identité demandées',
  redirectLabel: 'Adresse de retour',
  approve: 'Autoriser la connexion',
  deny: 'Refuser',
  termsLabel: 'Conditions d’utilisation',
  invalidTitle: 'Demande d’autorisation invalide',
  invalidDescription: 'Revenez dans votre assistant et relancez la connexion à MaxVideoAI.',
};

const es: Record<keyof typeof en, string> = {
  eyebrow: 'Conexión con MaxVideoAI',
  title: '¿Autorizar a este asistente de IA?',
  description: 'El asistente utilizará los permisos indicados a continuación. Cada generación requiere que confirmes su precio por separado.',
  afterApproval: 'Tras autorizar la conexión, vuelve a tu asistente y envía tu primera petición. Por ejemplo: «Me gustaría crear un reel para presentar lo que hago».',
  permissionsTitle: 'Permisos de identidad solicitados',
  redirectLabel: 'Dirección de retorno',
  approve: 'Autorizar la conexión',
  deny: 'Rechazar',
  termsLabel: 'Condiciones de uso',
  invalidTitle: 'Solicitud de autorización no válida',
  invalidDescription: 'Vuelve a tu asistente e inicia de nuevo la conexión con MaxVideoAI.',
};

export const MCP_OAUTH_CONSENT_COPY = { en, fr, es };
