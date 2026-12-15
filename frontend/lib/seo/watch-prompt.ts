/** Presentation only. Never feed an enhanced title back into a canonical slug. */
export const WATCH_BRAND_SUFFIX = ' — MaxVideoAI';

export function normalizeTitlePrimary(title: string): string {
  return title.trim().replace(/(?:\s+[—-]\s*MaxVideo\s*AI)+$/i, '').trim();
}

export function hasPromptTitle(title: string): boolean {
  return /\bprompts?\b/i.test(title);
}

export function watchSearchTitle(title: string, offersPrompt: boolean): string {
  const primary = normalizeTitlePrimary(title || '');
  if (!primary || !offersPrompt || hasPromptTitle(primary)) {
    return (primary || 'Video example') + WATCH_BRAND_SUFFIX;
  }
  // Keep the film, model and search terms intact. Editors can write a more specific
  // title including "prompt" to take precedence over this default for future films.
  // Put the prompt beside the subject when a film name follows a separator.
  const separator = primary.search(/\s+\|\s+|:\s+/);
  const subject = separator > 0 ? primary.slice(0, separator) : primary;
  const film = separator > 0 ? primary.slice(separator) : '';
  const suffix = film || /\b(?:video|example)$/i.test(subject) ? ' & Prompt' : ' | Prompt';
  return subject + suffix + film + WATCH_BRAND_SUFFIX;
}

export function distinctPromptNote(note: string | null | undefined, ...displayed: (string | null | undefined)[]) {
  const normalize = (value?: string | null) => value?.trim().replace(/\s+/g, ' ').toLowerCase();
  const key = normalize(note);
  return note && key && !displayed.some((text) => normalize(text) === key) ? note.trim() : null;
}

type Review = { id: string; seoTitle: string; h1: string; shortDescription: string; editorialPromptBreakdown?: string };
type Other = { id: string; title: string; h1?: string; status: string };

export function watchEditorialAdvice(draft: Review, hasPrompt: boolean, inventory: readonly Other[]) {
  const key = (v: string) => normalizeTitlePrimary(v).toLowerCase().replace(/[\s\p{P}\p{S}]+/gu, ' ').trim();
  const title = watchSearchTitle(draft.seoTitle, hasPrompt);
  const titleKey = key(title);
  const headingKey = key(draft.h1);
  const warnings: string[] = [];
  if (!draft.seoTitle.trim() || /\b(?:seo candidate|untitled|placeholder|todo|draft title)\b/i.test(draft.seoTitle)) {
    warnings.push('Remplacez le titre de travail par le modèle et une action précise du film.');
  }
  const peers = inventory.filter(item => item.id !== draft.id && item.status === 'approved');
  if (titleKey && peers.some(item => key(watchSearchTitle(item.title, true)) === titleKey)) {
    warnings.push('Une autre fiche approuvée utilise ce titre. Précisez la scène ou le mouvement.');
  }
  if (headingKey && peers.some(item => item.h1 && key(item.h1) === headingKey)) {
    warnings.push('Ce H1 existe déjà. Distinguez les deux films.');
  }
  if (!hasPrompt) warnings.push('Aucun prompt détecté. Vérifiez le contenu du lecteur avant publication.');
  else if (!hasPromptTitle(draft.seoTitle)) warnings.push('La mention du prompt sera ajoutée au titre. Vous pouvez l’intégrer directement à la formulation.');
  const note = distinctPromptNote(draft.editorialPromptBreakdown, draft.shortDescription);
  if (!note) warnings.push('Expliquez quelle consigne produit un effet visible et ce qui dépend des références, sans répéter la présentation.');
  return { title, warnings, note };
}
