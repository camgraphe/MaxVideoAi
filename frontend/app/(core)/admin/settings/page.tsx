import { AdminPageHeader } from '@/components/admin-system/shell/AdminPageHeader';
import { ToolDirectory } from './_components/ToolDirectory.client';

export const metadata = { title: 'Tous les outils' };

export default function AdminSettingsPage() {
  return <div className="ad-tools">
    <AdminPageHeader title="Tous les outils" description="Utilise l’étoile pour garder un outil dans le menu."/>
    <ToolDirectory diagnostics={process.env.TURNSTILE_DIAGNOSTICS_ENABLED === '1'}/>
  </div>;
}
