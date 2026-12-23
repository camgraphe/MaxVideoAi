'use client';

import clsx from 'clsx';
import { VIDEO_EXCERPT_PREPARATION_LIMITS } from '@/lib/video-excerpt';
import { useMemo, useCallback, useRef } from 'react';
import type { ChangeEvent, ClipboardEvent, DragEvent, ReactNode } from 'react';
import type { EngineCaps, EngineInputField, EngineModeUiCaps as CapabilityCaps } from '@/types/engines';
import { getWorkspaceReferenceSlots } from '@/components/composer/workspace-reference-layout';
import { resolveWorkspaceReferenceFieldDescription, resolveWorkspaceReferenceFieldTitle, workspaceReferenceCopy } from '@/components/composer/workspace-reference-copy';
import { getWorkspaceFrameCommand } from '@/components/composer/workspace-reference-commands';
import { getVisibleAssetSlots } from '@/lib/asset-slot-layout';
import { useI18n } from '@/lib/i18n/I18nProvider';
import { getLocalizedAssetDropzoneCopy, normalizeUiLocale } from '@/lib/ltx-localization';
import { normalizeMinimumImageSide } from '@/lib/image-dimension-constraints';
import { resolveEngineMediaFieldConstraint } from '@/lib/media-field-constraints';
import { buildAssetFieldHelperLines } from '@/components/asset-dropzone/asset-field-helper-lines';
import { AssetStrip, assetGridClass } from '@/components/asset-dropzone/AssetStrip';
import { AssetFieldTooltip } from '@/components/asset-dropzone/AssetFieldTooltip';
import { AssetFieldGuidance } from '@/components/asset-dropzone/AssetFieldGuidance';
import { AssetFieldDisabledBadge, AssetFieldDisabledNotice } from '@/components/asset-dropzone/AssetFieldDisabledState';
import { AssetDropzoneSlot } from '@/components/asset-dropzone/AssetDropzoneSlot';
import {
  buildAssetFieldTooltipLines,
  readMediaDuration,
  resolveAcceptedAudioInputTypes,
  resolveAssetFieldTitle,
  resolveAssetRoleDescription,
  resolveSlotLabel,
  validateEngineAudioFile,
  validateEngineImageFile,
  VEO_REFERENCE_WARNING_ENGINES,
} from '@/components/asset-dropzone/asset-dropzone-helpers';
import type { AssetDisabledPresentation, AssetFieldGuidance as AssetFieldGuidanceCopy, AssetFieldRole, AssetSlotAttachment, AssetUploadMeta, WorkspaceAssetPresentation } from '@/components/asset-dropzone/asset-dropzone-types';

export type { AssetDisabledPresentation, AssetFieldConfig, AssetFieldGuidance, AssetFieldRole, AssetSlotAttachment, AssetUploadMeta } from '@/components/asset-dropzone/asset-dropzone-types';
interface AssetDropzoneProps {
  engine: EngineCaps;
  caps?: CapabilityCaps;
  field: EngineInputField;
  required: boolean;
  isSoloField?: boolean;
  className?: string;
  role?: AssetFieldRole;
  assets: (AssetSlotAttachment | null)[];
  headerAction?: ReactNode;
  density?: 'default' | 'compact' | 'workspace' | 'strip';
  allowVideoExcerptImport?: boolean;
  renderWorkspaceSlot?: (asset: AssetSlotAttachment, slotIndex: number) => WorkspaceAssetPresentation;
  onSelect?: (field: EngineInputField, file: File, slotIndex: number, meta?: AssetUploadMeta) => void;
  onRemove?: (field: EngineInputField, index: number) => void;
  onError?: (message: string) => void;
  onOpenLibrary?: (field: EngineInputField, slotIndex?: number) => void;
  onUrlSelect?: (field: EngineInputField, url: string, slotIndex: number) => void;
  referenceWarning?: string;
  guidance?: AssetFieldGuidanceCopy | null;
  disabled?: boolean;
  disabledReason?: string | null;
  workspaceDisabledReasonContent?: ReactNode;
  disabledPresentation?: AssetDisabledPresentation;
}

export function AssetDropzone({
  engine,
  caps,
  field,
  required,
  isSoloField = false,
  className,
  role = 'generic',
  assets,
  headerAction,
  density = 'default',
  onSelect,
  allowVideoExcerptImport = false,
  renderWorkspaceSlot,
  onRemove,
  onError,
  onOpenLibrary,
  onUrlSelect,
  referenceWarning,
  guidance,
  disabled = false,
  disabledReason = null,
  workspaceDisabledReasonContent,
  disabledPresentation = 'default',
}: AssetDropzoneProps) {
  const { locale } = useI18n();
  const assetCopy = useMemo(() => getLocalizedAssetDropzoneCopy(normalizeUiLocale(locale)), [locale]);
  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);
  const maxCount = field.maxCount ?? 0;
  const minCount = required ? (field.minCount ?? 1) : 0;
  const limits = engine.inputLimits;
  const constraints = engine.inputSchema?.constraints ?? {};
  const mediaFieldConstraint = useMemo(
    () => resolveEngineMediaFieldConstraint({ engine, field }),
    [engine, field]);
  const minimumImageSidePx = normalizeMinimumImageSide(constraints.minImageSidePx);
  const acceptFormats = useMemo(() => {
    const configuredFormats = field.type === 'image' && field.acceptedFileExtensions?.length
      ? mediaFieldConstraint.acceptedFileExtensions
      : caps?.acceptsImageFormats?.length ? caps.acceptsImageFormats : constraints.supportedFormats;
    const formats = configuredFormats?.map((format) => format.toLowerCase()) ?? [];
    return density === 'workspace' && field.type === 'image' ? formats.filter((format) => ['jpg', 'jpeg', 'png', 'webp', 'gif', 'avif', 'heic', 'heif', 'bmp', 'tif', 'tiff'].includes(format.replace(/^\./, ''))) : formats;
  }, [caps?.acceptsImageFormats, constraints.supportedFormats, field.type, field.acceptedFileExtensions, density, mediaFieldConstraint.acceptedFileExtensions]);
  const accept = (() => {
    if (field.type === 'image') {
      return acceptFormats.length
        ? acceptFormats.map((ext) => `.${ext.replace(/^\./, '').toLowerCase()}`).join(',')
        : 'image/*';
    }
    if (field.type === 'audio') {
      return resolveAcceptedAudioInputTypes(mediaFieldConstraint);
    }
    return 'video/*';
  })();
  const hideRequiredSlotCopy =
    field.type === 'image' &&
    (role === 'primary' || role === 'reference') &&
    engine.modes.includes('t2v') &&
    engine.modes.includes('i2v');
  const isCollectionField = maxCount > 1;

  const filledAssetCount = useMemo(() => assets.filter((asset) => asset != null).length, [assets]);
  const displaySlots = useMemo(() => {
    if (density === 'strip') {
      return Array.from({ length: maxCount }, (_, slotIndex) => ({ slotIndex, asset: assets[slotIndex] ?? null }));
    }
    if (density === 'workspace') return getWorkspaceReferenceSlots({ assets, maxCount, minCount });
    return getVisibleAssetSlots({
      assets,
      maxCount,
      minCount,
    });
  }, [assets, maxCount, minCount, density]);
  const renderSlots = useMemo(() => {
    if (density === 'strip' || !isCollectionField || displaySlots.length <= 1) return displaySlots;
    const emptySlots = displaySlots.filter((slot) => slot.asset == null);
    const filledSlots = displaySlots.filter((slot) => slot.asset != null);
    return [...emptySlots, ...filledSlots];
  }, [displaySlots, isCollectionField, density]);
  const handleDisabledAttempt = useCallback(() => {
    if (disabledReason) {
      onError?.(disabledReason);
    }
  }, [disabledReason, onError]);

  const handleFile = useCallback(
    async (file: File, slotIndex: number) => {
      if (!onSelect) return;
      if (field.type === 'image') {
        const validation = await validateEngineImageFile({
          file, acceptFormats, minimumSidePx: minimumImageSidePx, engineLabel: engine.label, engineId: engine.id, locale, assetCopy,
        });
        if (!validation.ok) return onError?.(validation.message);
        onSelect(field, file, slotIndex, validation.dimensions);
        return;
      }
      if (field.type === 'video' && !file.type.startsWith('video/')) {
        onError?.(assetCopy.dropVideoFile);
        return;
      }
      if (field.type === 'audio') {
        const validation = validateEngineAudioFile({ file, constraint: mediaFieldConstraint, assetCopy });
        if (!validation.ok) return onError?.(validation.message);
      }
      if (field.type === 'video') {
        const maxSizeMB = constraints.maxVideoSizeMB ?? limits.videoMaxMB;
        if (maxSizeMB && file.size > maxSizeMB * 1024 * 1024) {
          onError?.(assetCopy.fileTooLarge(maxSizeMB));
          return;
        }
        const duration = await readMediaDuration(file, 'video');
        const modelMaxDurationSec = field.maxDurationSec ?? limits.videoMaxDurationSec ?? constraints.maxVideoDurationSec;
        const maxDurationSec = allowVideoExcerptImport && typeof modelMaxDurationSec === 'number'
          ? Math.max(modelMaxDurationSec, VIDEO_EXCERPT_PREPARATION_LIMITS.maxSourceSec) : modelMaxDurationSec;
        if (duration == null && typeof maxDurationSec === 'number') {
          onError?.(assetCopy.unableToReadVideoDuration);
          return;
        }
        if (typeof maxDurationSec === 'number' && duration != null && duration > maxDurationSec) {
          onError?.(assetCopy.videoMaxDuration(maxDurationSec));
          return;
        }
        onSelect(field, file, slotIndex, { durationSec: duration ?? undefined });
        return;
      }
      if (field.type === 'audio') {
        const duration = await readMediaDuration(file, 'audio');
        if (duration == null) {
          onError?.(assetCopy.unableToReadAudioDuration);
          return;
        }
        const minDurationSec = field.minDurationSec;
        const modelMaxDurationSec = field.maxDurationSec ?? limits.audioMaxDurationSec;
        const maxDurationSec = allowVideoExcerptImport && typeof modelMaxDurationSec === 'number'
          ? Math.max(modelMaxDurationSec, VIDEO_EXCERPT_PREPARATION_LIMITS.maxSourceSec) : modelMaxDurationSec;
        if (typeof minDurationSec === 'number' && duration < minDurationSec) {
          onError?.(assetCopy.audioMinDuration(minDurationSec));
          return;
        }
        if (typeof maxDurationSec === 'number' && duration > maxDurationSec) {
          onError?.(assetCopy.audioMaxDuration(maxDurationSec));
          return;
        }
        onSelect(field, file, slotIndex, { durationSec: duration, ...(allowVideoExcerptImport ? { prepareExcerpt: true } : {}) });
        return;
      }
      onSelect(field, file, slotIndex);
    },
    [
      allowVideoExcerptImport,
      acceptFormats,
      assetCopy,
      constraints.maxVideoSizeMB,
      constraints.maxVideoDurationSec,
      engine.label,
      engine.id,
      field,
      limits.audioMaxDurationSec,
      limits.videoMaxDurationSec,
      limits.videoMaxMB,
      mediaFieldConstraint,
      locale,
      minimumImageSidePx,
      onError,
      onSelect,
    ]
  );

  const onInputChange = useCallback(
    async (event: ChangeEvent<HTMLInputElement>, slotIndex: number) => {
      const file = event.target.files?.[0];
      event.target.value = '';
      if (!file) return;
      await handleFile(file, slotIndex);
    },
    [handleFile]
  );

  const handleDrop = useCallback(
    async (event: DragEvent<HTMLDivElement>, slotIndex: number) => {
      event.preventDefault();
      const file = event.dataTransfer.files?.[0];
      if (file) {
        await handleFile(file, slotIndex);
        return;
      }
      const text = event.dataTransfer.getData('text/uri-list') || event.dataTransfer.getData('text/plain');
      if (onUrlSelect && /^https?:\/\//i.test(text.trim())) {
        onUrlSelect(field, text.trim(), slotIndex);
      }
    },
    [field, handleFile, onUrlSelect]
  );

  const handlePaste = useCallback(
    async (event: ClipboardEvent<HTMLDivElement>, slotIndex: number) => {
      const clipboard = event.clipboardData;
      if (!clipboard) return;
      for (let index = 0; index < clipboard.items.length; index += 1) {
        const item = clipboard.items[index];
        if (item.kind === 'file') {
          const file = item.getAsFile();
          if (file) {
            event.preventDefault();
            await handleFile(file, slotIndex);
            return;
          }
        }
      }
      const text = clipboard.getData('text/plain').trim();
      if (onUrlSelect && /^https?:\/\//i.test(text)) {
        event.preventDefault();
        onUrlSelect(field, text, slotIndex);
      }
    },
    [field, handleFile, onUrlSelect]
  );

  const helperLines = useMemo(() => buildAssetFieldHelperLines({
    field, engine, caps, acceptFormats, minimumImageSidePx, mediaFieldConstraint, assetCopy,
  }), [field, engine, caps, acceptFormats, minimumImageSidePx, mediaFieldConstraint, assetCopy]);
  const workspaceHelperText = density === 'workspace' ? buildAssetFieldHelperLines({
    field, engine, caps, acceptFormats, minimumImageSidePx, mediaFieldConstraint, assetCopy, compact: true,
  }).join(' · ') : null;

  const defaultFieldTitle = resolveAssetFieldTitle(field, role, assetCopy);
  const frameCommand = getWorkspaceFrameCommand({ field, role, required }, engine);
  const frameTitle = frameCommand ? workspaceReferenceCopy(locale)[frameCommand] : null;
  const workspaceFieldTitle = resolveWorkspaceReferenceFieldTitle(field, role, locale);
  const fieldTitle = density === 'workspace'
    ? field.type === 'image' && (engine.modes.includes('t2v') || engine.modes.includes('i2v'))
      ? frameTitle ?? workspaceFieldTitle
      : workspaceFieldTitle
    : defaultFieldTitle;
  const roleDescription = role === 'reference' && field.type !== 'image' ? null : resolveAssetRoleDescription(role, assetCopy);
  const visibleHelperText = field.type === 'video' && helperLines.length ? helperLines.join(' · ') : null;
  const detailsTooltipLines = buildAssetFieldTooltipLines({
    roleDescription,
    fieldDescription: density === 'workspace' ? resolveWorkspaceReferenceFieldDescription(field, engine, locale) : field.description,
    referenceWarning,
    showReferenceWarning: role !== 'frame' && VEO_REFERENCE_WARNING_ENGINES.has(engine.id),
    helperLines,
  });
  const fullBleedSingleAsset =
    !isCollectionField &&
    displaySlots.length === 1 &&
    displaySlots[0]?.asset != null &&
    displaySlots[0].asset?.kind !== 'audio';
  const remainingSlotCount = isCollectionField ? Math.max(0, maxCount - filledAssetCount) : 0;
  const tooltipId = `asset-field-${engine.id}-${field.id}`.replace(/[^a-zA-Z0-9_-]/g, '-');
  const compactCollectionLayout = density !== 'strip' && isCollectionField && displaySlots.length > 1;
  const compactDensity = density !== 'default';
  const workspaceDensity = density === 'workspace';
  const multiSlotGridClass = assetGridClass(isCollectionField, displaySlots.length);
  const shouldLimitSoloWidth = isSoloField && displaySlots.length === 1 && !workspaceDensity;

  const renderSlot = ({ asset, slotIndex }: (typeof displaySlots)[number]) => {
    const canOpenLibrary = Boolean(onOpenLibrary && (field.type === 'image' || field.type === 'video' || field.type === 'audio'));
    const slotLabel = resolveSlotLabel(field, role, slotIndex, assetCopy);

    return (
      <AssetDropzoneSlot
        key={`${field.id}-slot-${slotIndex}`}
        accept={accept}
        mediaKind={field.type === 'audio' ? 'audio' : field.type === 'video' ? 'video' : 'image'}
        asset={asset}
        assetCopy={assetCopy}
        canOpenLibrary={canOpenLibrary}
        compactDensity={compactDensity}
        compactCollectionLayout={compactCollectionLayout}
        workspaceDensity={workspaceDensity}
        workspacePresentation={workspaceDensity && asset ? renderWorkspaceSlot?.(asset, slotIndex) : undefined}
        disabled={disabled}
        disabledReason={disabledReason}
        displaySlotCount={displaySlots.length}
        engineId={engine.id}
        filledAssetCount={filledAssetCount}
        fullBleedSingleAsset={fullBleedSingleAsset}
        hideRequiredSlotCopy={hideRequiredSlotCopy}
        inputRef={(element) => {
          inputRefs.current[slotIndex] = element;
        }}
        isCollectionField={isCollectionField}
        minCount={minCount}
        slotIndex={slotIndex}
        slotLabel={workspaceDensity && !isCollectionField ? fieldTitle ?? slotLabel : slotLabel}
        onDisabledAttempt={handleDisabledAttempt}
        onDrop={(event, targetSlotIndex) => {
          void handleDrop(event, targetSlotIndex);
        }}
        onInputChange={(event, targetSlotIndex) => {
          void onInputChange(event, targetSlotIndex);
        }}
        onOpenLibrarySlot={(targetSlotIndex) => onOpenLibrary?.(field, targetSlotIndex)}
        onPaste={(event, targetSlotIndex) => {
          void handlePaste(event, targetSlotIndex);
        }}
        onRemoveSlot={(targetSlotIndex) => onRemove?.(field, targetSlotIndex)}
        onSelectFileSlot={(targetSlotIndex) => inputRefs.current[targetSlotIndex]?.click()}
      />
    );
  };

  if (density === 'strip') {
    return <AssetStrip title={fieldTitle} className={className} tooltipId={tooltipId} details={detailsTooltipLines}>
      {renderSlots.map(renderSlot)}
    </AssetStrip>;
  }

  if (workspaceDensity) {
    const copy = workspaceReferenceCopy(locale);
    return <div className="app-reference-field" data-reference-field={field.id}>
      <div className="app-reference-field-heading"><strong>{fieldTitle}</strong>{required ? <small>{copy.required}</small> : null}{headerAction}</div>
      {workspaceHelperText ? <p className="app-reference-limits">{workspaceHelperText}</p> : null}
      {disabledReason ? <p className="app-reference-disabled" role="note">{workspaceDisabledReasonContent ?? disabledReason}</p> : null}
      <div className="app-reference-slots">
          {renderSlots.map(renderSlot)}
      </div>
      <details className="app-reference-guidance"><summary>{copy.details}</summary>
        {guidance ? <p>{guidance.label} {guidance.tooltip}</p> : null}
        {detailsTooltipLines.map((line) => <p key={line}>{line}</p>)}
      </details>
    </div>;
  }

  return (
    <div
      className={clsx(
        'flex min-w-0',
        shouldLimitSoloWidth ? 'w-full flex-none sm:max-w-[640px]' : 'w-full flex-1',
        workspaceDensity && 'h-full min-h-[150px]',
        className
      )}
    >
      <div
        className={clsx(
          'flex w-full flex-col rounded-input border border-dashed border-border bg-surface-glass-80 text-text-secondary dark:border-white/[0.07] dark:bg-[linear-gradient(180deg,rgba(255,255,255,0.03),rgba(255,255,255,0.018))] dark:text-white/68',
          workspaceDensity && 'app-reference-surface h-full',
          fullBleedSingleAsset ? 'relative min-h-[260px] overflow-hidden' : compactDensity ? 'gap-2 p-2.5' : 'gap-4 p-4',
          disabled && disabledReason && disabledPresentation !== 'auth-lock' && 'border-warning-border/70 bg-warning-bg/30 dark:border-[#f6c667]/25 dark:bg-[#f6c667]/[0.045]'
        )}
      >
        <div
          className={clsx(
            'flex items-center justify-between gap-3',
            fullBleedSingleAsset && 'absolute left-4 right-4 top-4 z-10'
          )}
        >
          <div className={clsx('flex min-w-0 items-center gap-2', disabled && disabledReason && 'flex-wrap')}>
            <span
              className={clsx(
                'truncate text-sm font-medium',
                fullBleedSingleAsset ? 'text-on-inverse drop-shadow-[0_1px_2px_rgba(0,0,0,0.55)]' : 'text-text-primary dark:text-white/92'
              )}
            >
              {fieldTitle}
            </span>
            <AssetFieldTooltip
              tooltipId={tooltipId}
              details={detailsTooltipLines}
              fullBleedSingleAsset={fullBleedSingleAsset}
            />
            <AssetFieldDisabledBadge disabled={disabled} presentation={disabledPresentation} reason={disabledReason} />
          </div>
          {headerAction ? <div className="shrink-0">{headerAction}</div> : null}
        </div>
        <div className={clsx('space-y-2', workspaceDensity && !fullBleedSingleAsset && (disabled ? 'min-h-8' : 'h-8'))}>
          <AssetFieldGuidance tooltipId={`${tooltipId}-guidance`} guidance={guidance} fullBleedSingleAsset={fullBleedSingleAsset} />
          <AssetFieldDisabledNotice disabled={disabled} presentation={disabledPresentation} reason={disabledReason} />
        </div>

        <div
          className={clsx(
            'grid gap-2',
            fullBleedSingleAsset && 'h-full',
            workspaceDensity && !fullBleedSingleAsset && 'min-h-0 flex-1',
            multiSlotGridClass
          )}
        >
          {renderSlots.map(renderSlot)}
        </div>
        {visibleHelperText || isCollectionField || workspaceDensity ? (
          <p className={clsx(
            'text-[11px] leading-4 text-text-muted dark:text-white/45',
            workspaceDensity && !fullBleedSingleAsset && 'flex h-8 items-end'
          )}>
            {[visibleHelperText, isCollectionField ? assetCopy.slotsRemaining(remainingSlotCount) : null].filter(Boolean).join(' · ')}
          </p>
        ) : null}
      </div>
    </div>
  );
}
