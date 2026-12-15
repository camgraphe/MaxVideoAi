import Link from 'next/link';
import { AdminDensity } from '@/components/admin/AdminDensity.client';
import { requireAdmin } from '@/server/admin';
import type { RoutingSearch } from './_lib/routing-filters';
import { routingScenarios } from './_lib/routing-scenarios';
import { installedRoutes } from './_lib/installed-routes';
import { RoutingWorkspace } from './_components/RoutingWorkspace.client';
import { RoutingSettings } from './_components/RoutingSettings';
import { RoutingRegister } from './_components/RoutingRegister';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const metadata = { title: 'Routage vidéo · Admin' };

export default async function AdminVideoRoutingPage({ searchParams }: { searchParams: Promise<RoutingSearch> }) {
  // The layout owns the redirect. Gate data access independently during parallel rendering.
  try {
    await requireAdmin();
  } catch {
    return null;
  }
  const params = await searchParams;
  const engine = typeof params.engine === 'string' ? params.engine : undefined;
  const wan = params.replay === 'wan-prime';
  const replay = params.view === 'replay';
  const view = wan || params.view === 'settings' ? 'settings' :
    replay || params.view === 'map' || (engine && !params.view) ? 'map' : 'attempts';
  const heading = <header className="ad-heading">
    <h1>Routage vidéo</h1>
    <div className="ar-tools">
      <nav className="ad-switch max-w-full overflow-x-auto" aria-label="Routage vidéo">
        {([['attempts','Tentatives'],['map','Carte et simulation'],['settings','Configuration']] as const).map(([id,label])=>
          <Link prefetch={false} key={id} href={'/admin/routing?view='+id} aria-current={view===id?'page':undefined}>{label}</Link>)}
      </nav>
      {view==='attempts' && <AdminDensity/>}
    </div>
  </header>;
  if (view === 'attempts') return <RoutingRegister params={params} heading={heading} />;
  return <div className="ar-report">
    {heading}
    {view==='settings' ? <RoutingSettings requested={wan}/> :
      <RoutingWorkspace key={String(replay)+'-'+engine} initialReplay={replay} initialEngine={engine}
        scenarios={routingScenarios()} routes={installedRoutes()}/>}
  </div>;
}
