import type { MarketingMediaItem } from '@/lib/marketing-media';
import { HAPPYWAN_EXAMPLE_IMPORT_SCHEMA, MarketingMediaError, record } from './snapshot';
import { importHappyWanExample, prepareReviewedHappyWanExample } from './happywan-example';
import { prepareMarketingPublicationImport } from './import-publication-manifest';
import { importPreparedMarketingCopy, type MarketingImportDependencies } from './import-copy';

export function previewMarketingPublicationImport(manifest: unknown) {
  return record(manifest).schemaVersion === HAPPYWAN_EXAMPLE_IMPORT_SCHEMA
    ? prepareReviewedHappyWanExample(manifest).preview
    : prepareMarketingPublicationImport(manifest).summary;
}

/** The authenticated admin importer verifies each independently reviewed source format. */
export async function importMarketingPublication(
  input: { manifest: unknown; actorId: string; permissionConfirmed: boolean },
  dependencies?: MarketingImportDependencies,
): Promise<MarketingMediaItem> {
  if (!input.actorId.trim()) throw new MarketingMediaError('An administrator is required.', 403);
  if (input.permissionConfirmed !== true)
    throw new MarketingMediaError('Confirm permission to copy the public video and all of its references.', 403);
  if (record(input.manifest).schemaVersion === HAPPYWAN_EXAMPLE_IMPORT_SCHEMA) {
    const { prepared } = prepareReviewedHappyWanExample(input.manifest);
    return importHappyWanExample(prepared, { ...input, approvedPlanSha256: prepared.fingerprint }, dependencies);
  }
  return importPreparedMarketingCopy({ ...input, prepared: prepareMarketingPublicationImport(input.manifest) }, dependencies);
}
