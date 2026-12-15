import { notFound } from 'next/navigation';
import { requireAdmin } from '@/server/admin';
import { fetchCheckoutReport, normalizeCheckoutReportRange } from '@/server/checkout-report';
import { checkoutFilter } from '@/server/checkout-report-page';
import { boundedRead } from '@/server/admin-overview-read';
import { CheckoutReportView } from './_components/CheckoutReportView';

export const dynamic='force-dynamic';

type PageProps={searchParams?:Promise<Record<string,string|string[]|undefined>>};

export const metadata = { title: 'Paiements' };

export default async function CheckoutReportPage({searchParams}:PageProps) {
  try { await requireAdmin(); } catch { notFound(); }
  const params=await searchParams;
  const range=normalizeCheckoutReportRange(params?.range);
  const filter=checkoutFilter(params);
  const report=process.env.DATABASE_URL ? await boundedRead(()=>fetchCheckoutReport(range,filter),7500) : null;
  return <CheckoutReportView range={range} filter={filter} report={report}/>;
}
