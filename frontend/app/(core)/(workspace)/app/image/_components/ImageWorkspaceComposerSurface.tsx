'use client';
import { imageQueueCopy } from '@/lib/image-queue-messages';
import { useOptionalI18n } from '@/lib/i18n/I18nProvider';
import { isGptImage26EngineId } from '@/lib/image/gptImage26';
import { assistanceSettings } from '@/lib/prompt-assistance/client-context';
import { imagePromptReviewKey } from '@/lib/prompt-assistance/application-review';

import type { FormEvent } from 'react';
import type { PendingGeneration } from '@/lib/pending-generations';
import { WorkspaceCreationHeading } from '../../_components/WorkspaceCreationHeading';
import type { EngineCaps } from '@/types/engines';
import type { ImageGenerationMode } from '@/types/image-generation';
import { WorkspaceEmptyPreview } from '@/components/composer/WorkspaceEmptyPreview.client';
import { WorkspaceOptionsButton } from '@/components/composer/WorkspaceOptionsButton.client';
import { useState, useRef, useCallback, useLayoutEffect } from 'react';
import { Composer, type AssetFieldConfig, type ComposerAttachment } from '@/components/Composer';
import { ImageAdvancedSettings } from '@/components/ImageAdvancedSettings';
import { ImageCountControl, ImageSettingsBar } from '@/components/ImageSettingsBar';
import { EngineSelect } from '@/components/ui/EngineSelect';
import { ComposerWorkspaceControls } from '@/components/composer/ComposerWorkspaceControls.client';
import { WorkspaceComposerModel } from '@/components/composer/WorkspaceComposerModel.client';
import { PROMPT_ASSISTANCE_PREVIEW } from '@/lib/prompt-assistance/preview-state';
import { ImageCompositePreviewDock, type ImageCompositePreviewEntry } from '@/components/groups/ImageCompositePreviewDock';
import { GPT_IMAGE_2_SIZE_CONSTRAINTS } from '@/lib/image/gptImage2';
import type { ImageWorkspaceCopy } from '../_lib/image-workspace-copy';
import type { HistoryEntry } from '../_lib/image-workspace-types';
import type { StarterMedia } from '@/lib/starter-media';
import { ImageStarterPreview, type ImageStarterNavigation } from './ImageStarterPreview.client';

type ControlOption = {
  value: string | number | boolean;
  label: string;
  disabled?: boolean;
};

interface ImageWorkspaceComposerSurfaceProps {
  assistanceAccountId?: string | null;
  starterPreview?: StarterMedia | null;
  starterNavigation?: ImageStarterNavigation;
  advancedSettingsTitle: string;
  aspectRatio: string | null;
  aspectRatioSelectOptions: ControlOption[];
  booleanSelectOptions: ControlOption[];
  background: string | null;
  backgroundSelectOptions: ControlOption[];
  composerError: string | null;
  composerReferenceAssets: Record<string, (ComposerAttachment | null)[]>;
  compositePreviewEntry: ImageCompositePreviewEntry | null;
  copiedUrl: string | null;
  currency: string;
  customImageHeight: string;
  customImageWidth: string;
  enableWebSearch: boolean;
  engineCapsList: EngineCaps[];
  modelPicker?: import('@/components/ui/engine-select/model-picker-types').EnginePickerContext;
  estimatedCostAmount: number | null;
  handleAddToLibrary: (url: string) => void;
  handleCopy: (url: string) => void;
  handleDownload: (url: string) => void;
  handleEditSelectedPreview: (url: string) => void;
  handleOpenHistoryEntry: (entry: HistoryEntry) => void;
  handleReferenceFile: (slotIndex: number, file: File) => Promise<void> | void;
  handleReferenceUrl: (slotIndex: number, url: string, source: 'paste' | 'library') => void;
  handleRemoveFromLibrary: () => void;
  handleRemoveReferenceSlot: (index: number) => void;
  handleRun: (event?: FormEvent<HTMLFormElement> | null, canContinue?:()=>boolean) => Promise<void> | void;
  imageCountOptions: ControlOption[];
  pendingGenerations: readonly PendingGeneration[];
  isInLibrary: boolean;
  isRemovingFromLibrary: boolean;
  isResolutionLocked: boolean;
  isSavingToLibrary: boolean;
  limitGenerations: boolean;
  maskUrl: string;
  mode: ImageGenerationMode;
  numImages: number;
  openLibraryForSlot: (slotIndex?: number) => void;
  outputFormat: string | null;
  outputCompression?: number | null;
  outputFormatSelectOptions: ControlOption[];
  previewEntry: HistoryEntry | undefined;
  prompt: string;
  quality: string | null;
  qualitySelectOptions: ControlOption[];
  referenceAssetFields: AssetFieldConfig[];
  resolution: string | null;
  resolutionSelectOptions: ControlOption[];
  resolvedCopy: ImageWorkspaceCopy;
  seed: string;
  selectedEngineCaps: EngineCaps;
  selectedEngineId: string;
  selectedPreviewImageIndex: number;
  style: string | null;
  styleSelectOptions: ControlOption[];
  setAspectRatio: (value: string | null) => void;
  setBackground: (value: string | null) => void;
  setCustomImageHeight: (value: string) => void;
  setCustomImageWidth: (value: string) => void;
  setEnableWebSearch: (value: boolean) => void;
  setEngineId: (value: string) => void;
  setError: (value: string | null) => void;
  setLimitGenerations: (value: boolean) => void;
  setMaskUrl: (value: string) => void;
  setMode: (value: ImageGenerationMode) => void;
  setNumImagesPreset: (value: number) => void;
  setOutputFormat: (value: string | null) => void;
  setOutputCompression?: (value: number | null) => void;
  setPrompt: (value: string) => void;
  setQuality: (value: string | null) => void;
  setResolutionPreset: (value: string) => void;
  setSeed: (value: string) => void;
  setSelectedPreviewImageIndex: (value: number) => void;
  setStyle: (value: string | null) => void;
  setThinkingLevel: (value: string | null) => void;
  setComplexity: (value: string | null) => void;
  setWatermark: (value: boolean) => void;
  showAspectRatioControl: boolean;
  showBackgroundControl: boolean;
  showCustomImageSizeControl: boolean;
  showEnableWebSearchControl: boolean;
  showLimitGenerationsControl: boolean;
  showMaskUrlControl: boolean;
  showNumImagesControl: boolean;
  showOutputFormatControl: boolean;
  showOutputCompressionControl?: boolean;
  showQualityControl: boolean;
  showResolutionControl: boolean;
  showSeedControl: boolean;
  showStyleControl: boolean;
  showThinkingLevelControl: boolean;
  showComplexityControl: boolean;
  showWatermarkControl: boolean;
  statusMessage: string | null;
  thinkingLevel: string | null;
  complexity: string | null;
  thinkingLevelSelectOptions: ControlOption[];
  complexitySelectOptions: ControlOption[];
  watermark: boolean;
}

export function ImageWorkspaceComposerSurface({
  assistanceAccountId,
  starterPreview,
  starterNavigation,
  advancedSettingsTitle,
  aspectRatio,
  aspectRatioSelectOptions,
  booleanSelectOptions,
  background,
  backgroundSelectOptions,
  composerError,
  composerReferenceAssets,
  compositePreviewEntry,
  copiedUrl,
  currency,
  customImageHeight,
  customImageWidth,
  enableWebSearch,
  engineCapsList, modelPicker,
  estimatedCostAmount,
  handleAddToLibrary,
  handleCopy,
  handleDownload,
  handleEditSelectedPreview,
  handleOpenHistoryEntry,
  handleReferenceFile,
  handleReferenceUrl,
  handleRemoveFromLibrary,
  handleRemoveReferenceSlot,
  handleRun,
  imageCountOptions,
  pendingGenerations,
  isInLibrary,
  isRemovingFromLibrary,
  isResolutionLocked,
  isSavingToLibrary,
  limitGenerations,
  maskUrl,
  mode,
  numImages,
  openLibraryForSlot,
  outputFormat,
  outputCompression,
  outputFormatSelectOptions,
  previewEntry,
  prompt,
  quality,
  qualitySelectOptions,
  referenceAssetFields,
  resolution,
  resolutionSelectOptions,
  resolvedCopy,
  seed,
  selectedEngineCaps,
  selectedEngineId,
  selectedPreviewImageIndex,
  style,
  styleSelectOptions,
  setAspectRatio,
  setBackground,
  setCustomImageHeight,
  setCustomImageWidth,
  setEnableWebSearch,
  setEngineId,
  setError,
  setLimitGenerations,
  setMaskUrl,
  setMode,
  setNumImagesPreset,
  setOutputFormat,
  setOutputCompression,
  setPrompt,
  setQuality,
  setResolutionPreset,
  setSeed,
  setSelectedPreviewImageIndex,
  setStyle,
  setThinkingLevel,
  setComplexity,
  setWatermark,
  showAspectRatioControl,
  showBackgroundControl,
  showCustomImageSizeControl,
  showEnableWebSearchControl,
  showLimitGenerationsControl,
  showMaskUrlControl,
  showNumImagesControl,
  showOutputFormatControl,
  showOutputCompressionControl,
  showQualityControl,
  showResolutionControl,
  showSeedControl,
  showStyleControl,
  showThinkingLevelControl,
  showComplexityControl,
  showWatermarkControl,
  statusMessage,
  thinkingLevel,
  complexity,
  thinkingLevelSelectOptions,
  complexitySelectOptions,
  watermark,
}: ImageWorkspaceComposerSurfaceProps) {
  const assistanceContext={selectedEngineId,mode,aspectRatio,resolution,quality,numImages,background,customImageHeight,customImageWidth,enableWebSearch,limitGenerations,maskUrl,outputFormat,seed,style,thinkingLevel,complexity,watermark,
    referenceFields:referenceAssetFields.map(({field,required,disabled})=>({field,required,disabled}))};
  const canReviewImageRatio=mode==='t2i'&&!maskUrl&&!Object.values(composerReferenceAssets).some(slots=>slots.some(Boolean));
  const engineSettings = (
    <div className="app-image-model-selector min-w-0">
      <EngineSelect
              picker={modelPicker}
        engines={engineCapsList}
        engineId={selectedEngineId}
        onEngineChange={setEngineId}
        mode={mode}
        onModeChange={(nextMode) => setMode(nextMode as ImageGenerationMode)}
        modeOptions={['t2i', 'i2i']}
        modeLabelOverrides={{
          t2i: resolvedCopy.modeTabs.generate,
          i2i: resolvedCopy.modeTabs.edit,
        }}
        showModeSelect={false}
        modeLayout="stacked"
        showBillingNote={false}
        variant="bar"
        controlPresentation="workspace"
        density="compact"
        className="min-w-0 flex-1"
      />
    </div>
  );
  const locale = useOptionalI18n()?.locale;
  const generationAllowed = useRef(false);
  useLayoutEffect(()=>()=>{generationAllowed.current=false;},[]);
  const updateGenerationPermission=useCallback((allowed:boolean)=>{generationAllowed.current=allowed;},[]);
  const [optionsOpen, setOptionsOpen] = useState(false);
  return (
    <div className="app-image-workspace-surface flex flex-col gap-1">
      <WorkspaceCreationHeading media="image" />
      {/* History can replace the preview without remounting the open model picker. */}
      <div className="min-w-0">
        {!PROMPT_ASSISTANCE_PREVIEW ? <section className="app-model-strip app-image-model-strip">{engineSettings}</section> : null}
        {!compositePreviewEntry ? (
          <div className="mt-1">
            {starterPreview && starterNavigation
              ? <ImageStarterPreview item={starterPreview} navigation={starterNavigation} />
              : <WorkspaceEmptyPreview media="image" />}
          </div>
        ) : (
          <ImageCompositePreviewDock
            density="workspace"
            entry={compositePreviewEntry}
            selectedIndex={selectedPreviewImageIndex}
            onSelectIndex={setSelectedPreviewImageIndex}
            onOpenModal={previewEntry ? () => handleOpenHistoryEntry(previewEntry) : undefined}
            onDownload={handleDownload}
            onCopyLink={handleCopy}
            onEditImage={handleEditSelectedPreview}
            onAddToLibrary={handleAddToLibrary}
            onRemoveFromLibrary={handleRemoveFromLibrary}
            isInLibrary={isInLibrary}
            isSavingToLibrary={isSavingToLibrary}
            isRemovingFromLibrary={isRemovingFromLibrary}
            copiedUrl={copiedUrl}
            showTitle={false}
          />
        )}
      </div>

      <ComposerWorkspaceControls modelControl={<WorkspaceComposerModel engines={engineCapsList} engineId={selectedEngineId}
        onEngineChange={setEngineId} mode={mode} onModeChange={nextMode => setMode(nextMode as ImageGenerationMode)}
        modeOptions={['t2i', 'i2i']} picker={modelPicker} />}>
      <form onSubmit={event=>{event.preventDefault();if(generationAllowed.current)void handleRun(event,()=>generationAllowed.current);}} className="app-image-composer space-y-4">
        {pendingGenerations.length && !composerError ? (
          <p role="status" className="text-sm text-text-secondary">{imageQueueCopy(locale).pending}</p>
        ) : null}
        {statusMessage ? (
          <p
            role="status"
            aria-live="polite"
            className="rounded-card border border-success-border bg-success-bg px-3 py-2 text-sm text-success"
          >
            {statusMessage}
          </p>
        ) : null}

        <Composer
          onGenerationPermissionChange={updateGenerationPermission}
          assistance={{ accountKey: assistanceAccountId ?? 'anonymous', scopeKey: JSON.stringify([assistanceAccountId, 'image', mode === 'i2i' ? 'edit' : 'create']), live: {surface: 'image', workflow: mode === 'i2i' ? 'edit' : 'create', engineId: selectedEngineId, mode, settings: assistanceSettings({aspectRatio, resolution, quality, numImages, background, customImageHeight, customImageWidth, enableWebSearch, limitGenerations, outputFormat, seed, style, thinkingLevel, complexity, watermark,...(maskUrl?{maskContent:'unavailable; describe the masked area in your message'}:{})}), references: []}, contextKey: JSON.stringify(assistanceContext), reviewKey:canReviewImageRatio?imagePromptReviewKey(assistanceContext):undefined }}
          density="workspace"
          compactPrompt
          engine={selectedEngineCaps}
          prompt={prompt}
          onPromptChange={setPrompt}
          price={estimatedCostAmount}
          isPricing={estimatedCostAmount === null && !composerError}
          disableGenerate={estimatedCostAmount === null}
          currency={currency}
          isLoading={false}
          pendingGenerations={pendingGenerations}
          error={composerError ?? undefined}
          promptField={{
            id: 'prompt',
            type: 'text',
            label: resolvedCopy.composer.promptLabel,
          }}
          promptRequired
          promptPlaceholder={resolvedCopy.composer.promptPlaceholder}
          promptPlaceholderWithAsset={
            resolvedCopy.composer.promptPlaceholderWithImage ?? resolvedCopy.composer.promptPlaceholder
          }
          assetFields={referenceAssetFields}
          assets={composerReferenceAssets}
          onAssetAdd={(_, file, slotIndex = 0) => {
            void handleReferenceFile(slotIndex, file);
          }}
          onAssetRemove={(_, index) => handleRemoveReferenceSlot(index)}
          onAssetUrlSelect={(_, url, slotIndex) => handleReferenceUrl(slotIndex, url, 'paste')}
          onOpenLibrary={(_, index) => openLibraryForSlot(index)}
          onNotice={setError}
          optionsControl={(showOutputCompressionControl || showBackgroundControl || showComplexityControl || showSeedControl || showThinkingLevelControl || showCustomImageSizeControl || showMaskUrlControl || showEnableWebSearchControl || showLimitGenerationsControl || showWatermarkControl) ? <WorkspaceOptionsButton open={optionsOpen} onToggle={() => setOptionsOpen((value) => !value)} /> : undefined}
          settingsBar={
            <ImageSettingsBar
              density="workspace"
              aspectRatio={
                showAspectRatioControl
                  ? {
                      value: aspectRatio ?? String(aspectRatioSelectOptions[0]?.value ?? ''),
                      options: aspectRatioSelectOptions,
                      onChange: setAspectRatio,
                    }
                  : undefined
              }
              resolution={
                showResolutionControl
                  ? {
                      value: resolution ?? String(resolutionSelectOptions[0]?.value ?? ''),
                      options: resolutionSelectOptions,
                      onChange: setResolutionPreset,
                      disabled: isResolutionLocked,
                    }
                  : undefined
              }
              quality={
                showQualityControl
                  ? {
                      value: quality ?? String(qualitySelectOptions[0]?.value ?? ''),
                      options: qualitySelectOptions,
                      onChange: setQuality,
                    }
                  : undefined
              }
              style={
                showStyleControl
                  ? {
                      value: style ?? String(styleSelectOptions[0]?.value ?? ''),
                      options: styleSelectOptions,
                      onChange: setStyle,
                    }
                  : undefined
              }
              outputFormat={
                showOutputFormatControl
                  ? {
                      value: outputFormat ?? String(outputFormatSelectOptions[0]?.value ?? ''),
                      options: outputFormatSelectOptions,
                      onChange: setOutputFormat,
                    }
                  : undefined
              }
            />
          }
          generateControl={
            showNumImagesControl ? (
              <ImageCountControl
                action
                value={numImages}
                options={imageCountOptions}
                onChange={setNumImagesPreset}
              />
            ) : undefined
          }
          onGenerate={() => {
            if(generationAllowed.current)void handleRun(null,()=>generationAllowed.current);
          }}
          generateLabel={resolvedCopy.runButton.idle}
          generateLoadingLabel={resolvedCopy.runButton.running}
          extraFields={
            <div className="space-y-6">
              {isGptImage26EngineId(selectedEngineId) && (resolution === 'auto' || quality === 'auto') ? (
                <p className="text-xs text-text-muted">{resolvedCopy.composer.gpt26AutoQuoteHint}</p>
              ) : null}
              <ImageAdvancedSettings
                open={optionsOpen}
                title={advancedSettingsTitle}
                outputCompression={showOutputCompressionControl && setOutputCompression ? {
                  label: resolvedCopy.composer.outputCompressionLabel, hint: resolvedCopy.composer.outputCompressionHint,
                  value: outputCompression ?? null, onChange: setOutputCompression,
                } : undefined}
                background={
                  showBackgroundControl
                    ? {
                        label: resolvedCopy.composer.backgroundLabel,
                        value: background ?? String(backgroundSelectOptions[0]?.value ?? 'auto'),
                        options: backgroundSelectOptions,
                        onChange: setBackground,
                      }
                    : undefined
                }
                seed={
                  showSeedControl
                    ? {
                        label: resolvedCopy.composer.seedLabel,
                        placeholder: resolvedCopy.composer.seedPlaceholder,
                        value: seed,
                        onChange: setSeed,
                      }
                    : undefined
                }
                thinkingLevel={
                  showThinkingLevelControl
                    ? {
                        label: resolvedCopy.composer.thinkingLevelLabel,
                        value: thinkingLevel ?? String(thinkingLevelSelectOptions[0]?.value ?? ''),
                        options: thinkingLevelSelectOptions,
                        onChange: setThinkingLevel,
                      }
                    : undefined
                }
                complexity={
                  showComplexityControl
                    ? {
                        label: resolvedCopy.composer.complexityLabel,
                        value: complexity ?? String(complexitySelectOptions[0]?.value ?? ''),
                        options: complexitySelectOptions,
                        onChange: setComplexity,
                      }
                    : undefined
                }
                customImageSize={
                  showCustomImageSizeControl
                    ? {
                        widthLabel: resolvedCopy.composer.customWidthLabel,
                        heightLabel: resolvedCopy.composer.customHeightLabel,
                        widthValue: customImageWidth,
                        heightValue: customImageHeight,
                        min: 16,
                        max: GPT_IMAGE_2_SIZE_CONSTRAINTS.maxEdge,
                        step: GPT_IMAGE_2_SIZE_CONSTRAINTS.multipleOf,
                        onWidthChange: setCustomImageWidth,
                        onHeightChange: setCustomImageHeight,
                      }
                    : undefined
                }
                maskUrl={
                  showMaskUrlControl
                    ? {
                        label: resolvedCopy.composer.maskUrlLabel,
                        placeholder: resolvedCopy.composer.maskUrlPlaceholder,
                        value: maskUrl,
                        onChange: setMaskUrl,
                      }
                    : undefined
                }
                enableWebSearch={
                  showEnableWebSearchControl
                    ? {
                        label: resolvedCopy.composer.enableWebSearchLabel,
                        value: enableWebSearch,
                        options: booleanSelectOptions,
                        onChange: setEnableWebSearch,
                      }
                    : undefined
                }
                limitGenerations={
                  showLimitGenerationsControl
                    ? {
                        label: resolvedCopy.composer.limitGenerationsLabel,
                        value: limitGenerations,
                        options: booleanSelectOptions,
                        onChange: setLimitGenerations,
                      }
                    : undefined
                }
                watermark={
                  showWatermarkControl
                    ? {
                        label: resolvedCopy.composer.watermarkLabel,
                        value: watermark,
                        options: booleanSelectOptions,
                        onChange: setWatermark,
                      }
                    : undefined
                }
              />
            </div>
          }
        />
      </form>
      </ComposerWorkspaceControls>
    </div>
  );
}
