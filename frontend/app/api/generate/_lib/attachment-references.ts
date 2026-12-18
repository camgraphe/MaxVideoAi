import { mergeOrderedImageProjections } from '@/lib/ordered-image-projections';
import { isWan3EngineId } from '@/lib/wan3-pricing';
import type { EngineInputSchema, Mode } from '@/types/engines';
import { isHappyHorseEngineId, supportsHappyHorseVideoEdit } from '@/lib/happy-horse-workflow';
import { isHappyWanEngineId } from '@/lib/happywan';
import type { ReferenceBudgetMediaItem, ReferenceBudgetValuesByField } from '@/lib/reference-budget';
import { isSoraEngineId } from '@/lib/sora';
import type { NormalizedAttachment } from './generation-attachment-types';

export type ReferenceProvenanceIssue =
  | {
      reason: 'missing-field-id';
      kind: ReferenceBudgetMediaItem['kind'];
      url: string;
    }
  | {
      reason: 'missing-kind';
      fieldId: string;
      url: string;
    };

type AttachmentReferenceParams = {
  attachments: NormalizedAttachment[];
  engineId: string;
  mode: Mode;
  soraImageUrl?: string;
  imageUrl?: unknown;
  image_url?: unknown;
  referenceImages?: unknown;
  reference_images?: unknown;
  rawAudioUrl?: string | null;
  endImageUrl?: string | null;
  inputSchema?: EngineInputSchema | null;
  isBytePlusV1a?: boolean;
};

type AttachmentReferenceResult = {
  maxUploadedBytes: number;
  firstFrameUrl: string | undefined;
  lastFrameUrl: string | undefined;
  requestedPrimaryImageUrl: string | undefined;
  normalizedReferenceImages: string[];
  videoUrls: string[];
  audioUrls: string[];
  resolvedAudioUrl: string | undefined;
  initialImageUrl: string | undefined;
  resolvedFirstFrameUrl: string | undefined;
  startImageUrl: string | undefined;
  sourceInputVideoUrl: string | undefined;
  referenceValuesByField: ReferenceBudgetValuesByField<string>;
  referenceMediaItems: ReferenceBudgetMediaItem[];
  referenceProvenanceIssues: ReferenceProvenanceIssue[];
};

type SourceVideoDurationResolution = {
  durationSec: number;
  durationLabel: string | undefined;
  sourceDurationSec: number | null;
  maxDurationSec: number | null;
  exceedsMax: boolean;
};

function trimString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim().length ? value.trim() : undefined;
}

function normalizeStringList(value: unknown): string[] {
  return Array.isArray(value)
    ? value
        .map((entry) => trimString(entry) ?? '')
        .filter((entry): entry is string => entry.length > 0)
    : [];
}

function uniqueNonEmpty(values: string[]): string[] {
  return values.filter((url, index, self) => url.length > 0 && self.indexOf(url) === index);
}

function positiveDuration(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) return value;
  return null;
}

export function deriveGenerationAttachmentReferences(params: AttachmentReferenceParams): AttachmentReferenceResult {
  const isHappyWan = isHappyWanEngineId(params.engineId);
  const maxUploadedBytes =
    params.attachments.reduce((max, attachment) => Math.max(max, attachment.size ?? 0), 0) ?? 0;
  const firstFrameUrl =
    params.attachments.find((attachment) => attachment.slotId === 'first_frame_url')?.url?.trim() ?? undefined;
  const lastFrameUrl =
    params.attachments.find(
      (attachment) => attachment.slotId === 'last_frame_url' || attachment.slotId === 'end_image_url'
    )?.url?.trim() ?? undefined;
  const primaryImageSlotIds = ['image_url', 'input_image', 'image'] as const;
  type PrimaryImageSlotId = (typeof primaryImageSlotIds)[number];
  const isPrimaryImageSlot = (
    slotId: string | null | undefined
  ): slotId is PrimaryImageSlotId =>
    primaryImageSlotIds.includes(slotId as PrimaryImageSlotId);
  const attachmentPrimaryImageIndex = params.attachments.findIndex(
    (attachment) =>
      attachment.kind === 'image' &&
      typeof attachment.url === 'string' &&
      (isPrimaryImageSlot(attachment.slotId) || (isHappyWan && attachment.slotId?.trim() === 'start_image_url'))
  );
  const attachmentPrimaryImageUrl =
    attachmentPrimaryImageIndex >= 0
      ? params.attachments[attachmentPrimaryImageIndex]?.url?.trim()
      : undefined;
  const directPrimaryImageUrl =
    trimString(params.soraImageUrl) ??
    trimString(params.imageUrl) ??
    trimString(params.image_url);
  const directEndImageUrl = trimString(params.endImageUrl);
  const isBytePlusI2v =
    params.isBytePlusV1a === true && params.mode === 'i2v';
  const bytePlusDirectPrimarySelected =
    isBytePlusI2v && Boolean(directPrimaryImageUrl);
  const bytePlusDirectEndSelected =
    isBytePlusI2v && Boolean(directEndImageUrl);
  const isKlingO3Ref2v =
    params.engineId.startsWith('kling-o3') && params.mode === 'ref2v';
  const selectedKlingO3StartAttachmentIndex = (() => {
    if (!isKlingO3Ref2v) return -1;
    for (let index = params.attachments.length - 1; index >= 0; index -= 1) {
      const attachment = params.attachments[index];
      if (
        attachment.slotId?.trim() === 'start_image_url' &&
        attachment.url?.trim()
      ) {
        return index;
      }
    }
    return params.attachments.findIndex(
      (attachment) =>
        attachment.slotId?.trim() === 'image_url' &&
        Boolean(attachment.url?.trim())
    );
  })();
  const requestedPrimaryImageUrl =
    directPrimaryImageUrl ?? attachmentPrimaryImageUrl;
  const referenceImagesInput = Array.isArray(params.referenceImages)
    ? params.referenceImages
    : Array.isArray(params.reference_images)
      ? params.reference_images
      : null;
  const attachmentReferenceImageUrls = params.attachments
    .filter((attachment) => {
      if (attachment.kind !== 'image' || typeof attachment.url !== 'string') return false;
      if (isHappyHorseEngineId(params.engineId)) {
        if (params.mode === 'v2v' && supportsHappyHorseVideoEdit(params.engineId)) {
          return attachment.slotId === 'reference_image_urls';
        }
        if (params.mode === 'ref2v') return attachment.slotId === 'image_urls' || attachment.slotId === 'reference_images';
        if (params.mode === 'v2v') return false;
      }
      return (
        attachment.slotId === 'image_urls' ||
        attachment.slotId === 'reference_images' ||
        attachment.slotId === 'reference_image_urls'
      );
    })
    .map((attachment) => attachment.url!.trim())
    .filter((url) => url.length > 0);
  // Older workspace clients also sent the middle frame in the flat reference image list.
  const middleFrameUrl = params.engineId === 'minimax-h3-max' && params.mode === 'ref2v'
    ? params.attachments.find((attachment) => (
      attachment.kind === 'image' && attachment.slotId?.trim() === 'middle_image_url'
    ))?.url?.trim()
    : undefined;
  const directReferenceImages = normalizeStringList(referenceImagesInput).filter(
    (url) => url !== middleFrameUrl || attachmentReferenceImageUrls.includes(url)
  );
  const normalizedReferenceImages = isHappyWan ? attachmentReferenceImageUrls
    : (isWan3EngineId(params.engineId) || ['flux-3-max','flux-3','flux-3-draft'].includes(params.engineId)) && params.mode === 'ref2v'
    || (['kling-v4', 'kling-v4-flash'].includes(params.engineId) && ['ref2v', 'v2v'].includes(params.mode))
    ? mergeOrderedImageProjections(directReferenceImages, attachmentReferenceImageUrls)
    : Array.from(new Set([...directReferenceImages, ...attachmentReferenceImageUrls]));
  const sourceOrderedEdit = params.mode === 'v2v' && ['seedance-2-6','seedance-2-6-flash','seedance-2-5','seedance-2-5-flash','seedance-2-0','seedance-2-0-fast','seedance-2-0-mini'].includes(params.engineId);
  const rawVideoUrls = params.attachments
    .filter((attachment) => attachment.kind === 'video' && typeof attachment.url === 'string')
    .sort((left, right) => sourceOrderedEdit
      ? Number(right.slotId?.trim() === 'video_url') - Number(left.slotId?.trim() === 'video_url') : 0)
    .map((attachment) => attachment.url!.trim())
    .filter((url) => url.length > 0);
  const videoUrls = params.mode === 'extend' || isHappyWan ? rawVideoUrls : uniqueNonEmpty(rawVideoUrls);
  const rawAudioUrls = params.attachments
      .filter((attachment) => attachment.kind === 'audio' && typeof attachment.url === 'string')
      .map((attachment) => attachment.url!.trim())
      .filter(Boolean);
  const audioUrls = isHappyWan ? rawAudioUrls : uniqueNonEmpty(rawAudioUrls);
  const referenceValuesByField = new Map<string, string[]>();
  const referenceMediaItems: ReferenceBudgetMediaItem[] = [];
  const referenceProvenanceIssues: ReferenceProvenanceIssue[] = [];
  const appendReferenceValue = (fieldId: string, rawUrl: string | undefined) => {
    const normalizedFieldId = fieldId.trim();
    const url = rawUrl?.trim();
    if (!normalizedFieldId || !url) return null;
    const currentValues = referenceValuesByField.get(normalizedFieldId);
    if (currentValues) {
      currentValues.push(url);
    } else {
      referenceValuesByField.set(normalizedFieldId, [url]);
    }
    return { fieldId: normalizedFieldId, url };
  };
  const appendTypedReferenceValue = (
    fieldId: string,
    rawUrl: string | undefined,
    kind: ReferenceBudgetMediaItem['kind']
  ) => {
    const referenceValue = appendReferenceValue(fieldId, rawUrl);
    if (referenceValue) referenceMediaItems.push({ ...referenceValue, kind });
  };

  for (const [attachmentIndex, attachment] of params.attachments.entries()) {
    const url = attachment.url?.trim();
    if (!url) continue;
    const fieldId = attachment.slotId?.trim();
    if (!fieldId) {
      if (attachment.kind) {
        referenceProvenanceIssues.push({
          reason: 'missing-field-id',
          kind: attachment.kind,
          url,
        });
      }
      continue;
    }
    if (
      attachment.kind === 'image' &&
      isBytePlusI2v &&
      isPrimaryImageSlot(fieldId)
    ) {
      if (
        bytePlusDirectPrimarySelected ||
        attachmentIndex !== attachmentPrimaryImageIndex
      ) {
        continue;
      }
      appendTypedReferenceValue(fieldId, url, 'image');
      continue;
    }
    if (
      attachment.kind === 'image' &&
      isBytePlusI2v &&
      fieldId === 'end_image_url'
    ) {
      continue;
    }
    if (
      isKlingO3Ref2v &&
      (fieldId === 'start_image_url' || fieldId === 'image_url') &&
      attachmentIndex !== selectedKlingO3StartAttachmentIndex
    ) {
      continue;
    }
    if (!attachment.kind) {
      appendReferenceValue(fieldId, url);
      referenceProvenanceIssues.push({
        reason: 'missing-kind',
        fieldId,
        url,
      });
      continue;
    }
    appendTypedReferenceValue(fieldId, url, attachment.kind);
  }

  const appendProjectionOnlyValues = (
    fieldId: string,
    projectedUrls: string[],
    representedUrls: string[],
    kind: ReferenceBudgetMediaItem['kind']
  ) => {
    const remainingRepresented = new Map<string, number>();
    representedUrls.forEach((url) => {
      remainingRepresented.set(url, (remainingRepresented.get(url) ?? 0) + 1);
    });
    projectedUrls.forEach((url) => {
      const representedCount = remainingRepresented.get(url) ?? 0;
      if (representedCount > 0) {
        remainingRepresented.set(url, representedCount - 1);
        return;
      }
      appendTypedReferenceValue(fieldId, url, kind);
    });
  };
  const appendScalarProjectionOnlyValue = (
    fieldId: string,
    projectedUrl: string,
    representedUrls: string[],
    kind: ReferenceBudgetMediaItem['kind']
  ) => {
    if (representedUrls.length > 0) return;
    appendTypedReferenceValue(fieldId, projectedUrl, kind);
  };

  const schemaFields = [
    ...(params.inputSchema?.required ?? []),
    ...(params.inputSchema?.optional ?? []),
  ];
  const resolveDirectMediaFieldId = (
    kind: ReferenceBudgetMediaItem['kind'],
    candidateFieldIds: readonly string[],
    fallbackFieldId: string
  ) => {
    const findCandidate = (activeOnly: boolean) =>
      candidateFieldIds
        .map((fieldId) =>
          schemaFields.find(
            (field) =>
              field.id === fieldId &&
              field.type === kind &&
              (!activeOnly ||
                !field.modes?.length ||
                field.modes.includes(params.mode))
          )
        )
        .find((field) => Boolean(field));
    return (
      findCandidate(true)?.id ??
      findCandidate(false)?.id ??
      fallbackFieldId
    );
  };
  const attachmentUrlsForSlots = (slotIds: readonly string[]) =>
    params.attachments
      .filter((attachment) =>
        slotIds.includes(attachment.slotId?.trim() ?? '')
      )
      .map((attachment) => attachment.url?.trim() ?? '')
      .filter((url) => url.length > 0);
  const directReferenceImageFieldId =
    schemaFields.find(
      (field) =>
        field.type === 'image' &&
        ['image_urls', 'reference_image_urls', 'reference_images'].includes(
          field.id
        ) &&
        (!field.modes?.length || field.modes.includes(params.mode))
    )?.id ?? (params.mode === 'v2v' ? 'reference_image_urls' : 'image_urls');
  appendProjectionOnlyValues(
    directReferenceImageFieldId,
    directReferenceImages,
    attachmentReferenceImageUrls,
    'image'
  );
  const directReferenceAudioFieldId = resolveDirectMediaFieldId(
    'audio',
    ['audio_url', 'audio_urls', 'reference_audio_urls', 'reference_audios'],
    'audio_url'
  );
  const directAudioUrl = trimString(params.rawAudioUrl);
  if (directAudioUrl) {
    appendScalarProjectionOnlyValue(
      directReferenceAudioFieldId,
      directAudioUrl,
      attachmentUrlsForSlots(['audio_url']),
      'audio'
    );
  }
  const resolvedAudioUrl = params.rawAudioUrl ?? audioUrls[0] ?? undefined;
  const initialImageUrl =
    params.mode === 'i2v' || params.mode === 'i2i' || params.mode === 'v2v' || params.mode === 'reframe'
      ? requestedPrimaryImageUrl
      : undefined;
  const startImageUrl =
    selectedKlingO3StartAttachmentIndex >= 0
      ? params.attachments[
          selectedKlingO3StartAttachmentIndex
        ]?.url?.trim()
      : params.attachments.find(
          (attachment) => attachment.slotId === 'start_image_url'
        )?.url?.trim();
  const resolvedFirstFrameUrl = params.mode === 'fl2v'
    ? firstFrameUrl ?? startImageUrl ?? requestedPrimaryImageUrl
    : firstFrameUrl;
  const sourceInputVideoUrl = sourceOrderedEdit || isHappyWan
    ? params.attachments.find(attachment => attachment.kind === 'video' && attachment.slotId?.trim() === 'video_url')?.url?.trim()
    : videoUrls[0];
  if (initialImageUrl && directPrimaryImageUrl) {
    const providerOverwriteSlots =
      isSoraEngineId(params.engineId) && params.mode === 'i2v'
        ? (['image_url', 'input_image'] as const)
        : (['image_url'] as const);
    const directImageIsFullyOverwritten =
      !bytePlusDirectPrimarySelected &&
      providerOverwriteSlots.every(
        (slotId) => attachmentUrlsForSlots([slotId]).length > 0
      );
    const directSoraImageAlreadyRepresented =
      isSoraEngineId(params.engineId) &&
      params.mode === 'i2v' &&
      providerOverwriteSlots.some((slotId) =>
        attachmentUrlsForSlots([slotId]).includes(directPrimaryImageUrl)
      );
    if (
      !directImageIsFullyOverwritten &&
      !directSoraImageAlreadyRepresented
    ) {
      appendTypedReferenceValue(
        resolveDirectMediaFieldId(
          'image',
          primaryImageSlotIds,
          'image_url'
        ),
        directPrimaryImageUrl,
        'image'
      );
    }
  }
  if (resolvedFirstFrameUrl) {
    const firstFrameSlotIds =
      params.mode === 'fl2v'
        ? (['first_frame_url', 'start_image_url', ...primaryImageSlotIds] as const)
        : (['first_frame_url'] as const);
    appendScalarProjectionOnlyValue(
      resolveDirectMediaFieldId(
        'image',
        firstFrameSlotIds,
        'first_frame_url'
      ),
      resolvedFirstFrameUrl,
      attachmentUrlsForSlots(firstFrameSlotIds),
      'image'
    );
  }
  if (lastFrameUrl) {
    appendScalarProjectionOnlyValue(
      resolveDirectMediaFieldId(
        'image',
        ['last_frame_url', 'end_image_url'],
        'last_frame_url'
      ),
      lastFrameUrl,
      attachmentUrlsForSlots(['last_frame_url', 'end_image_url']),
      'image'
    );
  }
  if (startImageUrl) {
    const startImageSlotIds =
      params.engineId.startsWith('kling-o3') && params.mode === 'ref2v'
        ? (['start_image_url', ...primaryImageSlotIds] as const)
        : (['start_image_url'] as const);
    appendScalarProjectionOnlyValue(
      resolveDirectMediaFieldId(
        'image',
        startImageSlotIds,
        'start_image_url'
      ),
      startImageUrl,
      attachmentUrlsForSlots(startImageSlotIds),
      'image'
    );
  }
  if (directEndImageUrl) {
    const directEndImageFieldId = resolveDirectMediaFieldId(
      'image',
      ['end_image_url'],
      'end_image_url'
    );
    if (bytePlusDirectEndSelected) {
      appendTypedReferenceValue(
        directEndImageFieldId,
        directEndImageUrl,
        'image'
      );
    } else {
      appendScalarProjectionOnlyValue(
        directEndImageFieldId,
        directEndImageUrl,
        attachmentUrlsForSlots(['end_image_url']),
        'image'
      );
    }
  }

  return {
    maxUploadedBytes,
    firstFrameUrl,
    lastFrameUrl,
    requestedPrimaryImageUrl,
    normalizedReferenceImages,
    videoUrls,
    audioUrls,
    resolvedAudioUrl,
    initialImageUrl,
    resolvedFirstFrameUrl,
    startImageUrl,
    sourceInputVideoUrl,
    referenceValuesByField: Object.fromEntries(referenceValuesByField),
    referenceMediaItems,
    referenceProvenanceIssues,
  };
}

export function resolveSourceVideoDurationSec(params: {
  mode: Mode;
  attachments: NormalizedAttachment[];
  sourceInputVideoUrl?: string;
  fallbackDurationSec: number;
  maxDurationSec?: number | null;
}): SourceVideoDurationResolution {
  const fallbackDurationSec = Math.max(1, Math.ceil(params.fallbackDurationSec || 1));
  const maxDurationSec =
    typeof params.maxDurationSec === 'number' && Number.isFinite(params.maxDurationSec)
      ? Math.max(1, Math.floor(params.maxDurationSec))
      : null;
  const isSourceVideoMode = params.mode === 'v2v' || params.mode === 'reframe' || params.mode === 'extend';
  if (!isSourceVideoMode) {
    return {
      durationSec: fallbackDurationSec,
      durationLabel: undefined,
      sourceDurationSec: null,
      maxDurationSec,
      exceedsMax: false,
    };
  }

  const sourceUrl = trimString(params.sourceInputVideoUrl);
  const sourceAttachment = params.attachments.find((attachment) => {
    if (attachment.kind !== 'video') return false;
    if (!sourceUrl) return true;
    return attachment.url?.trim() === sourceUrl;
  });
  const sourceDurationSec = positiveDuration(sourceAttachment?.durationSec);
  const shouldUseSourceDuration = params.mode === 'reframe';
  const durationSec = shouldUseSourceDuration && sourceDurationSec ? Math.max(1, Math.ceil(sourceDurationSec)) : fallbackDurationSec;

  return {
    durationSec,
    durationLabel: shouldUseSourceDuration ? `${durationSec}s` : undefined,
    sourceDurationSec,
    maxDurationSec,
    exceedsMax: Boolean(sourceDurationSec && maxDurationSec && sourceDurationSec > maxDurationSec),
  };
}
