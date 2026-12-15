import { notFound } from 'next/navigation';

import { requireAdmin } from '@/server/admin';
import { tariffModelOptions } from '@/server/admin-model-options';
import { TariffModels } from '@/components/admin/ModelOptions.client';
import { AdminPricingCockpit } from './_components/AdminPricingCockpit';

export const metadata = { title: 'Tarifs' };
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function AdminPricingPage() {
  try {
    await requireAdmin();
  } catch (error) {
    console.warn('[admin/pricing] access denied', error);
    notFound();
  }

  return <TariffModels options={tariffModelOptions()}><AdminPricingCockpit /></TariffModels>;
}
