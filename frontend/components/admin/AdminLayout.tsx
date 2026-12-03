import type { ReactNode } from 'react';
import { ADMIN_NAV_GROUPS } from '@/lib/admin/navigation';
import { isCreatorRewardsEnabled } from '@/config/creator-rewards';
import { AdminShell } from '@/components/admin/AdminShell';

type AdminLayoutProps = {
  children: ReactNode;
};

export function AdminLayout({ children }: AdminLayoutProps) {
  const navGroups = isCreatorRewardsEnabled()
    ? ADMIN_NAV_GROUPS.map((group) =>
        group.id === 'content'
          ? {
              ...group,
              items: [
                ...group.items,
                {
                  id: 'creator-rewards',
                  label: 'Creator rewards',
                  href: '/admin/creator-rewards',
                  icon: 'users',
                },
              ],
            }
          : group,
      )
    : ADMIN_NAV_GROUPS;
  return <AdminShell navGroups={navGroups}>{children}</AdminShell>;
}
