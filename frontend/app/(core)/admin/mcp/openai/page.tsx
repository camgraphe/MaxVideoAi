import { notFound } from 'next/navigation';
import { requireAdmin } from '@/server/admin';
import { loadPluginReport } from '@/server/openai-plugin-analytics/load';
import { OpenAiPluginView } from './_components/OpenAiPluginView';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function OpenAiPluginPage({ searchParams }: {
  searchParams: Promise<{ range?: string | string[] }>;
}) {
  try { await requireAdmin(); } catch { notFound(); }
  const { range } = await searchParams;
  return <OpenAiPluginView report={await loadPluginReport(range)} />;
}
