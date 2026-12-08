const INFRASTRUCTURE_DOMAINS = /(?:^|\.)fal\.(?:ai|media|run)\.?$/i;

export function getPublicEvidenceUrl(value: string | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    return INFRASTRUCTURE_DOMAINS.test(url.hostname) ? null : value;
  } catch {
    return null;
  }
}
