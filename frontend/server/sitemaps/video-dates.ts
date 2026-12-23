type VideoSitemapDateEntry = {
  publishedAt?: string | null;
  modifiedAt?: string | null;
};

type VideoSitemapDateVideo = {
  createdAt?: string | null;
};

function parseDate(value?: string | number | Date | null): Date | null {
  if (!value) {
    return null;
  }
  // Editorial rows can contain a PostgreSQL timestamp with a space and a
  // numeric offset. Reject rolled-over days and the legacy epoch sentinel.
  if (typeof value === 'string') {
    const day = value.slice(0, 10);
    const calendar = new Date(day);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !Number.isFinite(calendar.getTime())
      || calendar.toISOString().slice(0, 10) !== day) return null;
  }
  const date = new Date(value);
  return date.getTime() > 0 && date.getTime() <= Date.now() ? date : null;
}

function pickValidDate(...values: Array<string | number | Date | null | undefined>): Date | null {
  for (const value of values) {
    const date = parseDate(value);
    if (date) return date;
  }
  return null;
}

function formatSitemapDate(date: Date | null): string | null {
  return date ? date.toISOString().slice(0, 10) : null;
}

export function resolveVideoSitemapDates(entry: VideoSitemapDateEntry, video: VideoSitemapDateVideo) {
  const publicationDate = pickValidDate(entry.publishedAt, video.createdAt);
  const revision = parseDate(entry.modifiedAt);
  const modifiedDate = revision && (!publicationDate || revision >= publicationDate) ? revision : publicationDate;

  return {
    lastModified: formatSitemapDate(modifiedDate),
    publicationDate: publicationDate?.toISOString() ?? null,
  };
}
