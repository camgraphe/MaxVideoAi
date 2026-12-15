import type { ReviewCue } from './review-cue';
import type { ModerationSurface } from './moderation-filters';

export const qualityReasons = {
  general: 'Qualité générale',
  prompt: 'Respect du prompt',
  artifacts: 'Artefacts',
  motion: 'Mouvement',
  audio: 'Son ou voix',
  sync: 'Synchronisation',
  text: 'Texte dans l’image',
  face: 'Visages et anatomie',
  subject: 'Cohérence du sujet',
  voice: 'Diction ou prononciation',
  noise: 'Bruit ou saturation',
  cut: 'Début ou fin coupés',
  playback: 'Lecture du fichier',
} as const;
export type QualityReason = keyof typeof qualityReasons;
export type QualityMark = 'good' | 'issue';
export type QualitySample = { model: string; surface: ModerationSurface; mark: QualityMark; reason: QualityReason; cue?: ReviewCue };
export type QualitySession = ReadonlyMap<string, QualitySample>;

/** No prompt, user, media URL or generation ID ever goes into an export. */
export type QualityGroup = { model: string; surface: ModerationSurface; good: number; issue: number; reasons: Map<QualityReason, number> };
export function reviewSelection(samples: QualitySession, row: QualityGroup, mark: QualityMark, reason?: QualityReason) {
  return Array.from(samples, ([id, sample]) => ({ id, sample })).filter(({ sample }) =>
    sample.surface === row.surface && sample.model === row.model && sample.mark === mark &&
    (reason === undefined || sample.reason === reason));
}

export function qualitySummary(samples: QualitySession) {
  const groups = new Map<string, QualityGroup>();
  for (const { model, surface, mark, reason } of samples.values()) {
    const key = JSON.stringify([surface,model]);
    const entry = groups.get(key) ?? { model, surface, good: 0, issue: 0, reasons: new Map<QualityReason, number>() };
    entry[mark]++;
    if (mark === 'issue') entry.reasons.set(reason,(entry.reasons.get(reason) ?? 0) + 1);
    groups.set(key,entry);
  }
  return [...groups.values()].sort((a,b) => b.issue - a.issue || b.good - a.good || a.model.localeCompare(b.model, 'fr'));
}

function field(value: string) {
  const clean = value.replace(/[\n\r\t]/g,' ').trim();
  return '"' + (/^[=+@-]/.test(clean) ? "'" : '') + clean.replaceAll('"','""') + '"';
}

export function qualityCsv(samples: QualitySession, date: Date) {
  return qualityTableCsv(qualitySummary(samples).map(group=>({date,group})));
}

export function qualityTableCsv(entries:{date:Date; group:QualityGroup}[]) {
  const reasons = Object.keys(qualityReasons) as QualityReason[];
  const header = ['Bilan (UTC)', 'Type', 'Modèle', 'Examinées', 'Réussies', 'À revoir', ...reasons.map(key => qualityReasons[key])];
  const rows = entries.map(({group,date}) => [
    date.toISOString(), field(group.surface), field(group.model), group.good + group.issue, group.good, group.issue,
    ...reasons.map(key => group.reasons.get(key) ?? 0),
  ]);
  return '\uFEFF' + [header, ...rows].map(row => row.join(';')).join('\r\n');
}
