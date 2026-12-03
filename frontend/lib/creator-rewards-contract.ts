import catalog from '@/config/creator-reward-policies.json';
export type CreatorPlatform = 'youtube' | 'instagram' | 'tiktok' | 'x';
export type CreatorPostStatus = 'submitted' | 'approved' | 'rejected' | 'withdrawn';
export type CreatorRewardKind = 'welcome' | 'publication' | 'crosspost' | 'bonus';

export interface CreatorRewardPolicy {
  version: string;
  admissions: number;
  monthlyPostLimit: number;
  budgetCents: number;
  lifetimeCents: number;
  welcomeCents: number;
  welcomeDays: number;
  originalCents: number;
  crosspostCents: number;
  eligiblePlatforms: string[];
  observationDays: number;
  rewardDays: number;
  viewTiers: { minViews: number; bonusCents: number }[];
}
export function getCreatorRewardPolicy(version: string): CreatorRewardPolicy {
  if (!Object.hasOwn(catalog.versions, version)) throw new Error('Unrecognized creator reward policy.');
  return (catalog.versions as Record<string, CreatorRewardPolicy>)[version];
}
export const CREATOR_REWARD_POLICY = getCreatorRewardPolicy(catalog.activeVersion);
export function getCreatorViewBonus(policy: CreatorRewardPolicy, verifiedViews: number): number {
  return policy.viewTiers.reduce(
    (bonus, tier) => (verifiedViews >= tier.minViews ? Math.max(bonus, tier.bonusCents) : bonus),
    0,
  );
}

export interface CreatorEvidence {
  status: 'available' | 'manual';
  source: 'youtube-data' | 'oembed' | 'manual';
  checkedAt: string;
  title: string | null;
  author: string | null;
  text: string | null;
  views: number | null;
  publishedAt: string | null;
  brandMention: boolean;
  brandLink: boolean;
  creatorLink: boolean;
}
export interface CreatorMember {
  userId: string;
  policyVersion: string | null;
  policy: CreatorRewardPolicy | null;
  issuedCents: number;
  verifiedHandles: string[];
  joinedAt: string;
  admittedAt: string | null;
  trackingPath: string;
  clicks: number;
  monthlyUsage: { used: number; limit: number; resetsAt: string };
}
export interface CreatorReview {
  source?: 'youtube-analytics' | 'team';
  at: string;
  status: CreatorPostStatus;
  note: string;
  author: string | null;
  verifiedViews: number | null;
  organicViews: number | null;
  disclosureVerified: boolean;
  linkVerified: boolean;
  organicEvidence: string;
  creatorNote: string | null;
  reviewer?: string;
}
export interface CreatorAutomation {
  qualifiedAt?: string | null;
  status: 'pending' | 'needs_review' | 'needs_connection' | 'waiting' | 'verified' | 'unavailable' | 'ended';
  checkedAt: string | null;
  nextCheckAt: string | null;
  reason: string | null;
}
export interface CreatorClaim {
  monthlyLimitReached?: boolean;
  automation?: CreatorAutomation;
  id: string;
  userId: string;
  platform: CreatorPlatform;
  postUrl: string;
  originalClaimId: string | null;
  workId: string;
  proofNote: string;
  awardedCents: number;
  status: CreatorPostStatus;
  submittedAt: string;
  recheckNote: string | null;
  recheckAt: string | null;
  history: CreatorReview[];
  evidence: CreatorEvidence;
}
export interface CreatorLot {
  claimId: string;
  kind: CreatorRewardKind;
  postId: string | null;
  amountCents: number;
  remainingCents: number;
  expiresAt: string;
  grantedAt: string;
}
export interface CreatorDashboard {
  member: CreatorMember | null;
  claims: CreatorClaim[];
  lots: CreatorLot[];
}
export interface CreatorAdminClaim extends CreatorClaim {
  reviewAccount: {
    admitted: boolean;
    trackingPath: string;
    platformEligible: boolean;
    observedFrom: string;
    observedUntil: string;
  };
}
export interface CreatorAdminDashboard {
  members: CreatorMember[];
  claims: CreatorAdminClaim[];
  /** Continue reading older records with ?offset=. */
  nextOffset: number | null;
}
export interface CreatorGalleryPost {
  platform: CreatorPlatform;
  canonicalUrl: string;
  rewarded: boolean;
  author: string;
  verifiedViews: number | null;
  observedAt: string;
}
export type CreatorAction =
  | { action: 'join' }
  | { action: 'submit'; postUrl: string; proofNote?: string; originalClaimId?: string | null }
  | { action: 'requestRecheck'; claimId: string; note?: string }
  | { action: 'withdraw'; claimId: string };
export type CreatorAdminAction =
  | { action: 'admit'; userId: string }
  | { action: 'qualify'; claimId: string; originalClaimId: string | null; disclosureAtPublication: true }
  | { action: 'review'; claimId: string; decision: 'reject' | 'withdraw'; note: string }
  | {
      action: 'review';
      claimId: string;
      decision: 'approve';
      note: string;
      originalClaimId?: string | null;
      author: string;
      verifiedViews: number | null;
      organicViews?: number | null;
      organicEvidence?: string;
      ownershipVerified: boolean;
      brandVerified: boolean;
      disclosureVerified: boolean;
      linkVerified: boolean;
    };
