import { seedanceWorkflowEnabled } from '@/server/seedance-workflow-request';
import WorkspaceEntry from './WorkspaceEntry';
import { headers } from 'next/headers';
import { resolveInitialAppPreviewGroup } from '@/server/app-initial-preview';
import { allowLocalSeedanceDraftPreview } from './_lib/seedance-draft-local-preview-gate';

export const dynamic = 'force-dynamic';

type SearchParams = Record<string, string | string[] | undefined>;

function hasTargetedPreview(params: SearchParams): boolean {
  return Boolean(params.engine || params.engineId || params.job || params.from);
}

export default async function Page({ searchParams }: { searchParams?: Promise<SearchParams> }) {
  const params = (await searchParams) ?? {};
  const creatorMode = params.creator === '1';
  const initialPreviewGroup = creatorMode || hasTargetedPreview(params) ? null : await resolveInitialAppPreviewGroup();
  const localSeedanceDraftPreview = !creatorMode && params.draftPreview === '1' && allowLocalSeedanceDraftPreview({
    requested: params.draftPreview,
    host: (await headers()).get('host'),
    environment: process.env.NODE_ENV,
    sandbox: process.env.PRICING_SANDBOX,
  });

  const seedanceDraftWorkflowEnabled = !creatorMode && seedanceWorkflowEnabled(`http://${(await headers()).get('host') ?? 'invalid'}`);

  return <WorkspaceEntry key={creatorMode ? 'creator' : 'regular'} creatorMode={creatorMode} seedanceDraftWorkflowEnabled={seedanceDraftWorkflowEnabled} initialPreviewGroup={initialPreviewGroup} localSeedanceDraftPreview={localSeedanceDraftPreview} />;
}
