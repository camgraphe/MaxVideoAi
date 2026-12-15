import type { ReactNode } from 'react';
import { adminNavigation } from '@/lib/admin/navigation';
import { AdminShell } from '@/components/admin/AdminShell';

type AdminLayoutProps = {
  children: ReactNode;
};

export function AdminLayout({ children }: AdminLayoutProps) {
  return (
    <AdminShell navGroups={adminNavigation(process.env.TURNSTILE_DIAGNOSTICS_ENABLED === '1')}>
      {children}
    </AdminShell>
  );
}
