/** Enable the creator pilot only after its schema is installed. */
export function isCreatorRewardsEnabled(): boolean {
  return process.env.CREATOR_REWARDS_ENABLED === '1';
}
