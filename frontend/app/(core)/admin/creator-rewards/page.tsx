import { notFound } from 'next/navigation';
import { isCreatorRewardsEnabled } from '@/config/creator-rewards';
import { AdminPageHeader } from '@/components/admin-system/shell/AdminPageHeader';
import { CreatorPolicySimulator } from './_components/CreatorPolicySimulator.client';
import { CreatorReviewQueue } from './_components/CreatorReviewQueue.client';

export const dynamic = 'force-dynamic';

export default function CreatorRewardsAdminPage() {
  if (!isCreatorRewardsEnabled()) notFound();
  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Programme créateurs"
        description="Examine les candidatures, les posts d’origine et les justificatifs avant de valider un relevé ou une attribution."
      />
      <CreatorReviewQueue />
      <CreatorPolicySimulator />
    </div>
  );
}
