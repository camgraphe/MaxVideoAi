import { ManualCreditForm } from '@/components/admin/ManualCreditForm';
import { AdminInspectorPanel } from '@/components/admin-system/shell/AdminInspectorPanel';
import type { AdminUserProfile, AdminUserWallet } from '../_lib/admin-user-detail-types';

type Props={userId:string;profile:AdminUserProfile|null;wallet:AdminUserWallet|null;serviceRoleConfigured:boolean};

export function AdminUserSupportActionsSection({userId,profile,wallet,serviceRoleConfigured}:Props) {
  return <div className="ar-two">
    <AdminInspectorPanel title="Crédit manuel" sticky={false}>
      {wallet ? <ManualCreditForm userId={userId} accountLabel={profile?.email} embedded/> :
        <p className="ar-alert">Les données du portefeuille sont indisponibles.</p>}
    </AdminInspectorPanel>
    <ImpersonationPanel userId={userId} profile={profile} serviceRoleConfigured={serviceRoleConfigured}/>
  </div>;
}

function ImpersonationPanel({userId,profile,serviceRoleConfigured}:Omit<Props,'wallet'>) {
  const disabled=!serviceRoleConfigured||!profile?.email;
  return <AdminInspectorPanel title="Accéder à l’espace du client" sticky={false}>
    <p className="ar-note">Pour reproduire un problème de génération, de paiement ou de prise en main. Vous pourrez ensuite restaurer votre session admin.</p>
    {disabled ? <p className="ar-alert">{serviceRoleConfigured?'Aucune adresse e-mail disponible pour ce compte.':'Accès Supabase indisponible.'}</p> :
      <details className="ar-info mt-4">
        <summary>Vérifier le compte avant de changer de session</summary>
        <p className="break-all my-3">{profile.email} · {userId}</p>
        {profile.isAdmin && <p className="ar-alert">Ce compte a des droits administrateur. Vous hériterez de ses permissions. Quittez la session après le diagnostic.</p>}
        <form action="/api/admin/impersonate" method="post">
          <input type="hidden" name="userId" value={userId}/>
          <input type="hidden" name="redirectTo" value="/app"/>
          <input type="hidden" name="returnTo" value={`/admin/users/${userId}`}/>
          <button type="submit" className="ad-button">Ouvrir cette session</button>
        </form>
      </details>}
  </AdminInspectorPanel>;
}
