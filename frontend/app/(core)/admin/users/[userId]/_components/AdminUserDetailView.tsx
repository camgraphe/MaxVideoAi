import Link from 'next/link';
import { AdminPageHeader } from '@/components/admin-system/shell/AdminPageHeader';
import { ReportSummary, ReportTools } from '@/components/admin/reports/ReportSummary';
import { ReportPanels } from '@/components/admin/reports/ReportPanels.client';
import type { AdminUserDetailViewProps } from '../_lib/admin-user-detail-types';
import { buildMemberPulseItems } from '../_lib/admin-user-detail-metrics';
import { AdminUserIdentitySection } from './AdminUserIdentitySection';
import { AdminUserSupportActionsSection } from './AdminUserSupportActionsSection';
import { AdminUserUsageSection } from './AdminUserUsageSection';
import { AdminUserWalletLedgerSection } from './AdminUserWalletLedgerSection';

const colors=['blue','green','purple','amber'] as const;

export function AdminUserDetailView({userId,overview}:AdminUserDetailViewProps) {
  const {profile,wallet,usage}=overview;
  const id=encodeURIComponent(userId);
  return <div className="ar-report">
    <AdminPageHeader title={profile?.email??'Fiche utilisateur'} description={'Compte client · '+userId}
      actions={<>
        <Link prefetch={false} href="/admin/users" className="ad-button">Annuaire</Link>
        <Link prefetch={false} href={`/admin/jobs?userId=${id}`} className="ad-button">Générations</Link>
        <Link prefetch={false} href={`/admin/transactions?period=all&q=${id}`} className="ad-button">Transactions</Link>
        <Link prefetch={false} href={`/admin/audit?targetUserId=${id}`} className="ad-button">Audit</Link>
      </>}/>
    {!profile && <p className="ar-alert">{overview.serviceRoleConfigured
      ? 'Profil indisponible. Les données conservées sur les générations et les crédits restent consultables.'
      : 'Annuaire Supabase non configuré. L’accès à l’espace client est désactivé.'}</p>}
    {(!wallet || !usage) && <p className="ar-alert">Une partie des données est indisponible. Les indicateurs manquants sont signalés par un tiret.</p>}
    {wallet?.otherCurrencies && <p className="ar-alert">Plusieurs devises détectées. Les cumuls couvrent uniquement les mouvements en USD. Les reçus gardent leur devise d’origine.</p>}
    <ReportSummary label="Résumé du compte" items={buildMemberPulseItems(overview).map(({label,value,helper},i)=>({
      label,value,note:helper,tone:colors[i],
    }))}/>
    <ReportPanels label="Fiche utilisateur" extra={<ReportTools/>} panels={[
      {id:'activite',label:'Activité',content:<AdminUserUsageSection usage={usage} userId={userId}/>},
      {id:'portefeuille',label:'Portefeuille',content:<AdminUserWalletLedgerSection wallet={wallet} topups={overview.topups} userId={userId}/>},
      {id:'profil',label:'Profil',content:<AdminUserIdentitySection profile={profile}/>},
      {id:'assistance',label:'Assistance',content:<AdminUserSupportActionsSection key={userId} userId={userId} profile={profile}
        wallet={wallet} serviceRoleConfigured={overview.serviceRoleConfigured}/>},
    ]}/>
  </div>;
}
