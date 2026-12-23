import { LibraryOrganizationError, requireLibraryOwner } from './organization-validation';
import { createLibraryMediaReadAccess } from './read-access';
import { libraryReadRevision, loadLibraryMediaReadAsset } from './read-source';

export { loadLibraryMediaReadAsset } from './read-source';

export async function renewLibraryMediaReadAccess(userId: string, reference: unknown, revision: unknown) {
  requireLibraryOwner(userId);
  if (typeof revision !== 'string' || !/^ra_[a-f0-9]{64}$/.test(revision)) throw new LibraryOrganizationError('INVALID_READ_REFERENCE');
  const { asset, reference: ref } = await loadLibraryMediaReadAsset(userId, reference);
  if (libraryReadRevision(asset) !== revision) throw new LibraryOrganizationError('SOURCE_VERSION_CHANGED', 409);
  const access = await createLibraryMediaReadAccess(userId, asset, ref);
  if (!access.accessUrl) throw new LibraryOrganizationError('READ_ACCESS_UNAVAILABLE', 404);
  return access;
}
