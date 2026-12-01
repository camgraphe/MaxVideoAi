import { mediaReadAccessFields } from '@/lib/library-media-access';
import type { MediaReadAccess } from '@/lib/media-read-access';
import { useImageLibrarySelection } from './useImageLibrarySelection';
import { useCallback, useEffect, useMemo, useState, type Dispatch, type SetStateAction } from 'react';
import type { CharacterReferenceSelection, ImageGenerationMode } from '@/types/image-generation';
import type { EngineCaps } from '@/types/engines';
import { prepareImageFileForUpload } from '@/lib/client-image-upload';
import { ownedAuthFetch } from '@/lib/owned-auth-fetch';
import { useImageReferenceSlotLifecycle } from './useImageReferenceSlotLifecycle';
import {
  inferImageFormatFromUrl,
  isSupportedImageFormat,
  isSupportedImageMime,
} from '@/lib/image/formats';
import { getReferenceConstraints } from '@/lib/image/inputSchema';
import { createCharacterReferenceSlot } from '../_lib/image-workspace-character-references';
import { formatTemplate, type ImageWorkspaceCopy } from '../_lib/image-workspace-copy';
import {
  buildPersistableReferenceSlots,
  imageReferenceIdentity,
  cleanupSlotPreview,
  countRegularReferenceSelections,
  getReadyReferenceSlots,
  getReferenceSizeSignature,
  getSelectedCharacterReferences,
} from '../_lib/image-reference-slot-state';
import {
  DEFAULT_UPLOAD_LIMIT_MB,
  MAX_REFERENCE_SLOTS,
  type ImageLibraryModalState,
  type ReferenceSlotValue,
  type UploadFailure,
} from '../_lib/image-workspace-types';

type UseImageReferenceSlotsParams = {
  accountId: string | null;
  autoModeFromReferences: boolean;
  mode: ImageGenerationMode;
  resolvedCopy: ImageWorkspaceCopy;
  selectedEngineCaps?: EngineCaps;
  setError: Dispatch<SetStateAction<string | null>>;
  supportedReferenceFormats: string[];
  supportedReferenceFormatsLabel: string;
  toolsEnabled: boolean;
};

export function useImageReferenceSlots({
  accountId,
  autoModeFromReferences,
  mode,
  resolvedCopy,
  selectedEngineCaps,
  setError,
  supportedReferenceFormats,
  supportedReferenceFormatsLabel,
  toolsEnabled,
}: UseImageReferenceSlotsParams) {
  const { referenceSlots, setReferenceSlots, beginUpload, captureSelection } = useImageReferenceSlotLifecycle(accountId);
  const [libraryModal, setLibraryModal] = useState<ImageLibraryModalState>({
    open: false,
    slotIndex: null,
    selectionMode: 'reference',
    initialSource: 'all',
  });

  const referenceConstraints = useMemo(
    () =>
      selectedEngineCaps
        ? getReferenceConstraints(selectedEngineCaps, mode)
        : { min: mode === 'i2i' ? 1 : 0, max: 4, requires: mode === 'i2i' },
    [selectedEngineCaps, mode]
  );
  const referenceMinRequired = referenceConstraints.min;
  const referencePickerConstraints = useMemo(
    () =>
      autoModeFromReferences && selectedEngineCaps
        ? getReferenceConstraints(selectedEngineCaps, 'i2i')
        : referenceConstraints,
    [autoModeFromReferences, referenceConstraints, selectedEngineCaps]
  );
  const baseReferenceSlotLimit = Math.min(MAX_REFERENCE_SLOTS, referencePickerConstraints.max);
  const supportsCharacterReferences = toolsEnabled && baseReferenceSlotLimit > 0;
  const visibleReferenceSlots = useMemo(
    () => referenceSlots.slice(0, baseReferenceSlotLimit),
    [baseReferenceSlotLimit, referenceSlots]
  );
  const referenceSizeSignature = useMemo(
    () => getReferenceSizeSignature(visibleReferenceSlots),
    [visibleReferenceSlots]
  );
  const selectedCharacterReferences = useMemo(
    () => getSelectedCharacterReferences(visibleReferenceSlots),
    [visibleReferenceSlots]
  );
  const totalRegularReferenceSelections = useMemo(
    () => countRegularReferenceSelections(visibleReferenceSlots),
    [visibleReferenceSlots]
  );
  const characterSelectionLimit = useMemo(
    () =>
      supportsCharacterReferences
        ? Math.max(0, baseReferenceSlotLimit - totalRegularReferenceSelections)
        : 0,
    [baseReferenceSlotLimit, supportsCharacterReferences, totalRegularReferenceSelections]
  );
  const referenceSlotLimit = baseReferenceSlotLimit;
  const displayedReferenceSlotCount = referenceSlotLimit;
  const displayedReferenceSlots = visibleReferenceSlots;
  const selectedReferenceCount = useMemo(
    () => visibleReferenceSlots.filter((slot) => Boolean(slot)).length,
    [visibleReferenceSlots]
  );
  const referenceHelperText = useMemo(
    () => formatTemplate(resolvedCopy.composer.referenceHelper, { count: referenceSlotLimit }),
    [referenceSlotLimit, resolvedCopy.composer.referenceHelper]
  );
  const readyReferenceUrls = useMemo(
    () => getReadyReferenceSlots(visibleReferenceSlots).map((slot) => slot.url),
    [visibleReferenceSlots]
  );
  const readyReferenceSizes = useMemo(
    () => getReadyReferenceSlots(visibleReferenceSlots).map((slot) => ({ width: slot.width ?? null, height: slot.height ?? null })),
    [visibleReferenceSlots]
  );
  const combinedReferenceUrls = readyReferenceUrls;
  const hasAnyReferenceSelection = useMemo(
    () => visibleReferenceSlots.some((slot) => Boolean(slot)),
    [visibleReferenceSlots]
  );
  const persistableReferenceSlots = useMemo(
    () => buildPersistableReferenceSlots(referenceSlots.slice(0, MAX_REFERENCE_SLOTS)),
    [referenceSlots]
  );

  useEffect(() => {
    setReferenceSlots((previous) => {
      let mutated = false;
      const next = previous.slice();
      for (let index = baseReferenceSlotLimit; index < next.length; index += 1) {
        if (next[index]) {
          cleanupSlotPreview(next[index]);
          next[index] = null;
          mutated = true;
        }
      }
      return mutated ? next : previous;
    });
  }, [baseReferenceSlotLimit, setReferenceSlots]);

  const showUnsupportedFormatError = useCallback(() => {
    setError(
      formatTemplate(resolvedCopy.errors.unsupportedFormat, {
        formats: supportedReferenceFormatsLabel || 'JPG, JPEG, PNG, WEBP',
      })
    );
  }, [resolvedCopy.errors.unsupportedFormat, setError, supportedReferenceFormatsLabel]);

  const isSupportedReferenceAsset = useCallback(
    (mime?: string | null, locator?: string | null) => {
      if (!supportedReferenceFormats.length) return true;
      const supportedByMime = isSupportedImageMime(supportedReferenceFormats, mime);
      if (supportedByMime != null) {
        return supportedByMime;
      }
      const inferredFormat = inferImageFormatFromUrl(locator);
      if (!inferredFormat) {
        return true;
      }
      return isSupportedImageFormat(supportedReferenceFormats, inferredFormat);
    },
    [supportedReferenceFormats]
  );

  const handleRemoveReferenceSlot = useCallback((index: number) => {
    setReferenceSlots((previous) => {
      const next = previous.slice();
      cleanupSlotPreview(next[index]);
      next[index] = null;
      return next;
    });
  }, [setReferenceSlots]);

  const handleReferenceFile = useCallback(
    async (index: number, file: File | null) => {
      if (!file) {
        return;
      }
      if (!file.type.startsWith('image/')) {
        setError(resolvedCopy.errors.onlyImages);
        return;
      }
      const tempUrl = URL.createObjectURL(file);
      const slotId = crypto.randomUUID();
      setReferenceSlots((previous) => {
        const next = previous.slice();
        cleanupSlotPreview(next[index]);
        next[index] = {
          id: slotId,
          url: tempUrl,
          previewUrl: tempUrl,
          name: file.name,
          status: 'uploading',
          source: 'upload',
        };
        return next;
      });
      const operation = beginUpload(index, slotId);
      try {
        const preparedFile = await prepareImageFileForUpload(file, {
          maxBytes: DEFAULT_UPLOAD_LIMIT_MB * 1024 * 1024,
        });
        if (!operation.isCurrent()) return;
        const formData = new FormData();
        formData.append('file', preparedFile, preparedFile.name);
        const response = await ownedAuthFetch('/api/uploads/image', accountId, {
          method: 'POST',
          body: formData,
          signal: operation.signal,
        });
        if (!operation.isCurrent()) return;
        const payload = await response.json().catch(() => null);
        if (!operation.isCurrent()) return;
        if (!response.ok || !payload?.ok) {
          const uploadError = new Error(
            typeof payload?.error === 'string' ? payload.error : 'UPLOAD_FAILED'
          ) as UploadFailure;
          uploadError.code = typeof payload?.error === 'string' ? payload.error : 'UPLOAD_FAILED';
          if (typeof payload?.maxMB === 'number') {
            uploadError.maxMB = payload.maxMB;
          }
          throw uploadError;
        }
        const asset = payload.asset as {
          id: string;
          url: string;
          width?: number | null;
          height?: number | null;
          ref?: unknown;
          assetId?: string;
        };
        setReferenceSlots((previous) => {
          const next = previous.slice();
          const current = next[index];
          if (!current || current.id !== slotId) {
            return previous;
          }
          next[index] = {
            ...mediaReadAccessFields(asset as MediaReadAccess),
            id: slotId,
            ref: imageReferenceIdentity(asset),
            url: asset.url,
            previewUrl: asset.url,
            name: file.name,
            status: 'ready',
            source: 'upload',
            width: asset.width ?? null,
            height: asset.height ?? null,
          };
          if (current.previewUrl && current.previewUrl !== asset.url) {
            try {
              URL.revokeObjectURL(current.previewUrl);
            } catch {}
          }
          return next;
        });
      } catch (uploadError) {
        if (!operation.isCurrent()) return;
        console.error('[image-workspace] reference upload failed', uploadError);
        setReferenceSlots((previous) => {
          const next = previous.slice();
          const current = next[index];
          if (!current || current.id !== slotId) return previous;
          if (current?.previewUrl) {
            try {
              URL.revokeObjectURL(current.previewUrl);
            } catch {}
          }
          next[index] = null;
          return next;
        });
        const failure = uploadError as UploadFailure;
        const code = failure?.code;
        if (code === 'FILE_TOO_LARGE') {
          const limit =
            typeof failure?.maxMB === 'number' && Number.isFinite(failure.maxMB)
              ? failure.maxMB
              : DEFAULT_UPLOAD_LIMIT_MB;
          setError(formatTemplate(resolvedCopy.errors.fileTooLarge, { maxMB: limit }));
        } else if (code === 'UNAUTHORIZED') {
          setError(resolvedCopy.errors.unauthorized);
        } else {
          setError(resolvedCopy.errors.uploadFailed);
        }
      } finally {
        operation.finish();
      }
    },
    [
      accountId,
      beginUpload,
      resolvedCopy.errors.fileTooLarge,
      resolvedCopy.errors.onlyImages,
      resolvedCopy.errors.unauthorized,
      resolvedCopy.errors.uploadFailed,
      setError,
      setReferenceSlots,
    ]
  );

  const authorizeSelection = useCallback(async () => {
    const isCurrent = captureSelection();
    try {
      const { ensureReferenceRights } = await import('@/components/legal/ensure-reference-rights.client');
      await ensureReferenceRights(accountId);
      return isCurrent();
    } catch (failure) {
      if (isCurrent() && !(failure instanceof DOMException && failure.name === 'AbortError')) setError(resolvedCopy.errors.uploadFailed);
      return false;
    }
  }, [accountId, captureSelection, resolvedCopy.errors.uploadFailed, setError]);

  const handleReferenceUrl = useCallback(
    async (index: number, url: string, source: ReferenceSlotValue['source']) => {
      if (!url) return;
      if (!isSupportedReferenceAsset(null, url)) {
        showUnsupportedFormatError();
        return;
      }
      if (!await authorizeSelection()) return false;
      setReferenceSlots((previous) => {
        const next = previous.slice();
        cleanupSlotPreview(next[index]);
        next[index] = {
          id: crypto.randomUUID(),
          url,
          previewUrl: url,
          status: 'ready',
          source: source ?? 'paste',
        };
        return next;
      });
      return true;
    },
    [authorizeSelection, isSupportedReferenceAsset, showUnsupportedFormatError, setReferenceSlots]
  );

  const resolveTargetReferenceSlotIndex = useCallback(
    (preferredIndex: number | null = null) => {
      if (preferredIndex != null && preferredIndex >= 0 && preferredIndex < referenceSlotLimit) {
        return preferredIndex;
      }
      const emptyIndex = referenceSlots.slice(0, referenceSlotLimit).findIndex((slot) => slot === null);
      if (emptyIndex >= 0) {
        return emptyIndex;
      }
      return Math.max(0, referenceSlotLimit - 1);
    },
    [referenceSlotLimit, referenceSlots]
  );

  const closeLibraryModal = useCallback(() => {
    setLibraryModal({ open: false, slotIndex: null, selectionMode: 'reference', initialSource: 'all' });
  }, []);

  const openCharacterLibrary = useCallback(() => {
    setLibraryModal({
      open: true,
      slotIndex: null,
      selectionMode: 'character',
      initialSource: 'character',
    });
  }, []);

  const { handleLibrarySelect, handleLibrarySelectMany } = useImageLibrarySelection({
    opening: libraryModal,
    intent: JSON.stringify([accountId, selectedEngineCaps?.id, autoModeFromReferences ? 'auto' : mode, libraryModal.open, libraryModal.slotIndex, libraryModal.selectionMode]),
    limit: referenceSlotLimit, slotIndex: libraryModal.slotIndex, supported: isSupportedReferenceAsset,
    unsupported: showUnsupportedFormatError, setSlots: setReferenceSlots, close: closeLibraryModal,
  });

  const openLibraryForSlot = useCallback((index?: number) => {
    const append = referenceSlotLimit > 1 && index !== undefined && Number.isInteger(index)
      && index >= 0 && index < referenceSlotLimit && referenceSlots[index] == null;
    setLibraryModal({ open: true, slotIndex: append ? null : index ?? null, selectionMode: 'reference', initialSource: 'all' });
  }, [referenceSlotLimit, referenceSlots]);

  const toggleCharacterReference = useCallback(
    async (reference: CharacterReferenceSelection) => {
      if (!supportsCharacterReferences) {
        return;
      }
      const existingIndex = referenceSlots.findIndex((slot) => slot?.characterReference?.id === reference.id);
      if (existingIndex >= 0) {
        setReferenceSlots((previous) => {
          const next = previous.slice();
          cleanupSlotPreview(next[existingIndex]);
          next[existingIndex] = null;
          return next;
        });
        return;
      }
      if (selectedCharacterReferences.length >= characterSelectionLimit) {
        return;
      }
      const nextIndex = resolveTargetReferenceSlotIndex(libraryModal.slotIndex);
      if (nextIndex >= referenceSlotLimit || !await authorizeSelection()) {
        return;
      }
      setReferenceSlots((previous) => {
        const next = previous.slice();
        cleanupSlotPreview(next[nextIndex]);
        next[nextIndex] = createCharacterReferenceSlot(reference);
        return next;
      });
    },
    [
      authorizeSelection,
      characterSelectionLimit,
      libraryModal.slotIndex,
      referenceSlotLimit,
      referenceSlots,
      resolveTargetReferenceSlotIndex,
      selectedCharacterReferences.length,
      supportsCharacterReferences,
      setReferenceSlots,
    ]
  );

  return {
    characterSelectionLimit,
    closeLibraryModal,
    combinedReferenceUrls,
    displayedReferenceSlotCount,
    displayedReferenceSlots,
    handleLibrarySelect,
    handleLibrarySelectMany,
    handleReferenceFile,
    handleReferenceUrl,
    handleRemoveReferenceSlot,
    hasAnyReferenceSelection,
    libraryModal,
    openCharacterLibrary,
    openLibraryForSlot,
    persistableReferenceSlots,
    readyReferenceSizes,
    readyReferenceUrls,
    referenceHelperText,
    referenceMinRequired,
    referenceSizeSignature,
    referenceSlotLimit,
    selectedReferenceCount,
    selectedCharacterReferences,
    setReferenceSlots,
    supportsCharacterReferences,
    toggleCharacterReference,
  };
}
