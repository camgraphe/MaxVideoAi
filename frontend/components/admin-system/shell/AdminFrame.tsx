import './admin-workspace.css';
import './admin-rail.css';
import './admin-controls.css';
import './admin-register.css';
import './admin-report.css';
import './admin-quick-access.css';
import type { ReactNode } from 'react';
import type { AdminTheme, RowDensity } from '@/components/admin/admin-preferences.client';

type AdminFrameProps = {
  sidebar: ReactNode;
  topbar: ReactNode;
  children: ReactNode;
  overlay?: ReactNode;
  theme?: AdminTheme;
  collapsed?: boolean;
  density?: RowDensity;
};

export function AdminFrame({ sidebar, topbar, children, overlay, theme, collapsed, density }: AdminFrameProps) {
  return <div className="admin-workspace" lang="fr" data-admin-theme={theme} data-compact-nav={collapsed || undefined} data-density={density}>
    <a className="ad-skip" href="#admin-main">Aller au contenu</a>
    {sidebar}
    <div className="ad-page">
      {topbar}
      <main id="admin-main" tabIndex={-1}>{children}</main>
    </div>
    {overlay}
  </div>;
}
