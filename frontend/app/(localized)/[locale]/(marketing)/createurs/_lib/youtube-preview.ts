type PublicationDraft = {
  title: string;
  description: string;
  synthetic: boolean;
  commercial: boolean;
  publishAt: string | null;
};

function localFutureInstant(value: string, now: number) {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);
  if (!match) return null;
  const [year, month, day, hours, minutes] = match.slice(1).map(Number);
  const local = new Date(value);
  if (local.getTime() <= now || local.getFullYear() !== year || local.getMonth() + 1 !== month ||
      local.getDate() !== day || local.getHours() !== hours || local.getMinutes() !== minutes) return null;
  return local.toISOString();
}

export function previewYouTubeDraft(draft: PublicationDraft, now = Date.now()) {
  const title = draft.title.trim();
  const description = draft.description.trim();
  if (!title || title.length > 100 || /[<>]/.test(title)) {
    return { ok: false, error: 'Le titre doit contenir 1 à 100 caractères, sans chevrons.' } as const;
  }
  if (new TextEncoder().encode(description).byteLength > 5000 || /[<>]/.test(description)) {
    return { ok: false, error: 'La description doit tenir dans 5 000 octets, sans chevrons.' } as const;
  }
  const instant = draft.publishAt === null ? null : localFutureInstant(draft.publishAt, now);
  if (draft.publishAt !== null && !instant) {
    return { ok: false, error: 'Choisis une date et une heure futures dans ton fuseau.' } as const;
  }
  return {
    ok: true,
    video: {
      snippet: { title, description },
      status: instant
        ? { privacyStatus: 'private', publishAt: instant, containsSyntheticMedia: draft.synthetic }
        : { privacyStatus: 'public', containsSyntheticMedia: draft.synthetic },
    },
    commercial: draft.commercial,
  } as const;
}
