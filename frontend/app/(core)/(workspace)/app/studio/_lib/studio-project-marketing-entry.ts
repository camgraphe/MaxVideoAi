import { studioStarterCard, studioStarterId, type IdeaStarter } from '@/lib/studio/studio-starters';

// The account-only entry may never override an in-progress draft or create a chat.
export function isStudioCreditEntry(query: {
  panel?: unknown; starter?: unknown; example?: unknown; continueDraft?: unknown;
}) {
  return query.panel === 'credits' && query.starter === undefined &&
    query.example === undefined && query.continueDraft === undefined;
}

const STARTERS = ['product-ad','storyboard-to-video','cinematic-scene'] as const;
export type StudioMarketingStarter = typeof STARTERS[number] | IdeaStarter;
export function resolveStudioMarketingStarter(value: unknown): StudioMarketingStarter | null {
  const card = studioStarterCard(value, 'en');
  return card ? studioStarterId(card.id) : STARTERS.find(starter => starter === value) ?? null;
}

/** A draft brief: the user reviews it and chooses when to send. */
export function studioMarketingStarterMessage(starter: unknown,locale: string): string {
  const card = studioStarterCard(starter, locale === 'fr' || locale === 'es' ? locale : 'en');
  if (card) return card.draft;
  const key = STARTERS.find(legacy => legacy === starter);
  if (!key) return '';
  const messages = locale === 'fr' ? {
    'product-ad': 'Une scène produit calme au bord de l’eau. Aide-moi à affiner la lumière et à préparer un clip court. Présente le modèle, les réglages et le devis exact. Ne génère rien sans mon accord.',
    'storyboard-to-video': 'Aide-moi à transformer mon storyboard en vidéo.',
    'cinematic-scene': 'Aide-moi à créer une scène cinématographique.',
  } : locale === 'es' ? {
    'product-ad': 'Una escena de producto tranquila junto al agua. Ayúdame a definir la luz y preparar un clip corto. Muéstrame el modelo, los ajustes y el precio exacto. No generes hasta que lo apruebe.',
    'storyboard-to-video': 'Ayúdame a convertir mi storyboard en un video.',
    'cinematic-scene': 'Ayúdame a crear una escena cinematográfica.',
  } : {
    'product-ad': 'A quiet product scene by the water. Help me refine the light and prepare one short clip. Show me the model, settings and exact quote. Do not generate until I approve.',
    'storyboard-to-video': 'Help me turn my storyboard into a video.',
    'cinematic-scene': 'Help me create a cinematic scene.',
  };
  return messages[key];
}
