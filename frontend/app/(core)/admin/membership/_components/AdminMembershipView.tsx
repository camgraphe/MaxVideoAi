'use client';
import { PricingWarnings } from '@/components/admin-system/pricing/PricingWarnings';

import { RefreshCw } from 'lucide-react';
import { AdminEmptyState } from '@/components/admin-system/feedback/AdminEmptyState';
import { AdminLoadingPanel } from '@/components/admin-system/feedback/AdminLoadingPanel';
import { AdminNotice } from '@/components/admin-system/feedback/AdminNotice';
import { AdminPricingHistory } from '@/components/admin-system/pricing/AdminPricingHistory';
import { useAdminMembershipController } from '../_hooks/useAdminMembershipController';

const percent=new Intl.NumberFormat('fr-FR',{style:'percent',maximumFractionDigits:2});

export function AdminMembershipView() {
  const controller=useAdminMembershipController();
  return <div className="ar-report pc-page">
    <header className="ad-heading">
      <h1>Anciennes adhésions</h1>
      <button type="button" className="ad-button" onClick={()=>void controller.refresh()} disabled={controller.refreshing}>
        <RefreshCw size={14} className={controller.refreshing?'motion-safe:animate-spin':''}/>Actualiser
      </button>
    </header>
    <p className="ar-note">Les remises liées aux adhésions ont pris fin. Le tarif standard s’applique aux nouvelles générations. Cette archive est en lecture seule.</p>
    <PricingWarnings warnings={controller.inventory?.warnings??[]}/>
    {controller.error && <AdminNotice tone="error">{controller.error.message}</AdminNotice>}
    {controller.loading ? <AdminLoadingPanel rows={3}/> : controller.inventory?.tiers.length ?
      <section>
        <h2 className="text-sm font-semibold">Anciens niveaux d’adhésion</h2>
        <div className="pc-tiers" data-testid="membership-tier-inventory">
          {controller.inventory.tiers.map(tier=><dl key={tier.tier}>
            <dt className="font-semibold capitalize">{tier.tier}</dt>
            <dd>Seuil cumulé · {tier.spendThresholdCents.toLocaleString('fr-FR')} centimes</dd>
            <dd>Ancienne remise · {percent.format(tier.discountPercent)}</dd>
          </dl>)}
        </div>
      </section> : <AdminEmptyState>Anciennes adhésions indisponibles.</AdminEmptyState>}
    <AdminPricingHistory events={controller.history} title="Historique des adhésions"
      description="Les 100 dernières interventions sont consultables, sans modification ni restauration."
      emptyLabel="Aucune modification enregistrée." loading={controller.historyLoading} locked/>
  </div>;
}
