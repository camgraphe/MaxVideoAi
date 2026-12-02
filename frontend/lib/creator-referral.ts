export const creatorReferral = {
  source: 'creator',
  medium: 'referral',
  campaign: 'creator-pilot',
} as const;

export function isCreatorReferralCode(value: unknown): value is string {
  return typeof value === 'string' && /^[a-f0-9]{24}$/.test(value);
}

export function isCreatorReferralTouch({
  source, medium, campaign, content,
}: { source: string; medium: string; campaign?: string; content?: string }) {
  return source === creatorReferral.source && medium === creatorReferral.medium &&
    campaign === creatorReferral.campaign && isCreatorReferralCode(content);
}

export function creatorReferralDestination(code: string) {
  return '/?' + new URLSearchParams({
    utm_source: creatorReferral.source,
    utm_medium: creatorReferral.medium,
    utm_campaign: creatorReferral.campaign,
    utm_content: code,
  });
}
