import { notFound } from 'next/navigation';
import { resolveExcludeAdminParam } from '@/lib/admin/exclusions';
import { requireAdmin } from '@/server/admin';
import { loadAdminMobileReport } from '@/server/admin-mobile-report';
import { resolveAdminMcpRange } from '../mcp/_lib/admin-mcp-helpers';
import { MobileReportView } from './_components/MobileReportView';

export const metadata = { title: 'App mobile' };
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export default async function MobileAdminPage({searchParams}: {
  searchParams:Promise<{range?:string;platform?:string;excludeAdmin?:string}>;
}) {
  try { await requireAdmin(); } catch { notFound(); }
  const params = await searchParams;
  const {label,query} = resolveAdminMcpRange(params.range);
  const platform = params.platform === 'ios' || params.platform === 'android' || params.platform === 'unknown'
    ? params.platform : 'all';
  const excludeAdmin = resolveExcludeAdminParam(params.excludeAdmin);
  const data = await loadAdminMobileReport({from:query.from,to:query.to,excludeAdmin,platform});
  return <MobileReportView data={data} range={label} from={query.from} to={query.to} platform={platform} excludeAdmin={excludeAdmin}/>;
}
