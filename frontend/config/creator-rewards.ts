/** Enable the creator pilot only after its schema is installed. */
export function isCreatorRewardsEnabled(): boolean {
  return process.env.CREATOR_REWARDS_ENABLED === '1';
}

export const creatorPreviewLabel = 'Programme créateurs · essai local';

export function isLocalCreatorPreview(): boolean {
  return process.env.NODE_ENV === 'development' &&
    process.env.NEXT_PUBLIC_ENV_LABEL === creatorPreviewLabel &&
    /^http:\/\/127\.0\.0\.1:\d+$/.test(process.env.NEXT_PUBLIC_SITE_URL ?? '');
}
