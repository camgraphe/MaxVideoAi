import { getBaseEngineIncludingHidden } from '@/lib/engines';
import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';

import { adminErrorToResponse, requireAdmin } from '@/server/admin';
import { PricingAdminError } from '@/server/pricing-admin/errors';
import { loadPricingPolicyInventory } from '@/server/pricing-admin/policy-service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    await requireAdmin(req);
  } catch (error) {
    return adminErrorToResponse(error);
  }
  try {
    const inventory = await loadPricingPolicyInventory();
    const providerComparisons = inventory.providerComparisons.map(row=>({
      ...row, engineLabel:getBaseEngineIncludingHidden(row.engineId)?.label ?? null,
    }));
    return NextResponse.json({ ok:true, inventory:{...inventory,providerComparisons} }, {headers:{'Cache-Control':'private, no-store'}});
  } catch (error) {
    if (error instanceof PricingAdminError) {
      return NextResponse.json({ ok: false, error: error.code, message: error.message }, { status: error.status });
    }
    return NextResponse.json({ ok: false, error: 'persistence_failed' }, { status: 500 });
  }
}
