import { notFound } from 'next/navigation';
import { resolveExcludeAdminParam } from '@/lib/admin/exclusions';
import { requireAdmin } from '@/server/admin';
import { loadPluginReport } from '@/server/openai-plugin-analytics/load';
import { OpenAiPluginView } from './_components/OpenAiPluginView';

export const metadata = { title: 'Plugin ChatGPT' };
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function OpenAiPluginPage({ searchParams }: {
  searchParams: Promise<{ range?: string | string[]; date?: string | string[]; excludeAdmin?: string | string[] }>;
}) {
  try { await requireAdmin(); } catch { notFound(); }
  const { range, excludeAdmin, date } = await searchParams;
  const report = await loadPluginReport(range, resolveExcludeAdminParam(excludeAdmin), date);
  return <OpenAiPluginView report={report} />;
}
