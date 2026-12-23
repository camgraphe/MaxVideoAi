'use client';

import {
  type ChangeEvent,
  type ClipboardEvent as ReactClipboardEvent,
  type DragEvent as ReactDragEvent,
  type Ref,
} from 'react';
import { Loader2, WandSparkles } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import type { AngleToolEngineDefinition, AngleToolEngineId, AngleToolNumericParams } from '@/types/tools-angle';
import { AngleCameraControls } from './angle-camera-controls';
import { AngleOrbitSelector } from './angle-orbit-selector';
import { AngleSourceImagePanel } from './angle-source-image-panel';
import type { AngleCopy } from '../_lib/angle-workspace-copy';
import { formatUsdCompact } from '../_lib/angle-workspace-helpers';
import type { UploadedImage } from '../_lib/angle-workspace-types';

interface AngleGenerationSettingsPanelProps {
  copy: AngleCopy;
  engineId: AngleToolEngineId;
  engines: readonly AngleToolEngineDefinition[];
  error: string | null;
  estimatedCostUsd: number | null;
  priceFailed: boolean;
  onRetryPrice: () => void;
  safeMode: boolean;
  fileInputRef: Ref<HTMLInputElement>;
  generateBestAngles: boolean;
  generating: boolean;
  onAuthRequired: () => void;
  onEngineIdChange: (engineId: AngleToolEngineId) => void;
  onFileSelect: (event: ChangeEvent<HTMLInputElement>) => void;
  onGenerate: () => void;
  onGenerateBestAnglesChange: (enabled: boolean) => void;
  onLibraryOpen: () => void;
  onParamsChange: (params: AngleToolNumericParams) => void;
  onRemoveSource: () => void;
  onSourceDragActiveChange: (active: boolean) => void;
  onSourceDrop: (event: ReactDragEvent<HTMLDivElement>) => void;
  onSourcePaste: (event: ReactClipboardEvent<HTMLDivElement>) => void;
  onUploadRequest: () => void;
  params: AngleToolNumericParams;
  selectedEngine?: AngleToolEngineDefinition;
  sourceDragActive: boolean;
  sourceImage: UploadedImage | null;
  uploading: boolean;
  userPresent: boolean;
}

export function AngleGenerationSettingsPanel({
  copy,
  engineId,
  engines,
  error,
  estimatedCostUsd,
  priceFailed,
  onRetryPrice,
  safeMode,
  fileInputRef,
  generateBestAngles,
  generating,
  onAuthRequired,
  onEngineIdChange,
  onFileSelect,
  onGenerate,
  onGenerateBestAnglesChange,
  onLibraryOpen,
  onParamsChange,
  onRemoveSource,
  onSourceDragActiveChange,
  onSourceDrop,
  onSourcePaste,
  onUploadRequest,
  params,
  selectedEngine,
  sourceDragActive,
  sourceImage,
  uploading,
  userPresent,
}: AngleGenerationSettingsPanelProps) {
  return (
    <Card className="min-w-0 border border-border bg-surface p-4 sm:p-5">
      <div className="space-y-5">
        <div className="grid min-w-0 grid-cols-1 gap-4 min-[540px]:grid-cols-2">
          <AngleSourceImagePanel
            copy={copy}
            fileInputRef={fileInputRef}
            onAuthRequired={onAuthRequired}
            onFileSelect={onFileSelect}
            onLibraryOpen={onLibraryOpen}
            onRemoveSource={onRemoveSource}
            onSourceDragActiveChange={onSourceDragActiveChange}
            onSourceDrop={onSourceDrop}
            onSourcePaste={onSourcePaste}
            onUploadRequest={onUploadRequest}
            sourceDragActive={sourceDragActive}
            sourceImage={sourceImage}
            uploading={uploading}
            userPresent={userPresent}
          />
          <AngleOrbitSelector
            params={params}
            onParamsChange={onParamsChange}
            generateBestAngles={generateBestAngles}
            onGenerateBestAnglesChange={onGenerateBestAnglesChange}
            supportsMultiOutput={Boolean(selectedEngine?.supportsMultiOutput)}
            sourceImage={sourceImage}
            copy={copy}
          />
        </div>
        <AngleCameraControls copy={copy} onParamsChange={onParamsChange} params={params} safeMode={safeMode} multiple={generateBestAngles} />

        <label className="flex flex-wrap items-center gap-3 text-sm text-text-primary">
          <span className="w-20">{copy.engine}</span>
          <select
            value={engineId}
            aria-label={copy.engineSelect}
            onChange={(event) => onEngineIdChange(event.target.value as AngleToolEngineId)}
            className="min-h-10 w-40 min-w-0 flex-1 rounded-lg border border-border bg-bg px-2 text-sm text-text-primary"
          >
            {engines.map((engine) => (
              <option key={engine.id} value={engine.id}>{copy.engines[engine.id].label}</option>
            ))}
          </select>
        </label>
        <p className="text-xs text-text-secondary" aria-live="polite">
          {engineId === 'flux-multiple-angles' ? copy.engineHelpFlux
            : params.tilt < 0 ? copy.engineHelpQwen : copy.engines[engineId].description}
        </p>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
          <div className="text-sm text-text-secondary" aria-live="polite" data-angle-price>
            {!userPresent && estimatedCostUsd === null ? copy.referenceName : priceFailed ? (
              <>{copy.priceError} <button type="button" className="min-h-9 underline" onClick={onRetryPrice}>{copy.retry}</button></>
            ) : (
              <>{copy.estimatedCost} <strong className="text-text-primary">{estimatedCostUsd === null ? '…' : formatUsdCompact(estimatedCostUsd)}</strong></>
            )}
          </div>
          <Button
            type="button"
            variant="primary"
            className="w-full gap-2 sm:w-auto"
            onClick={userPresent ? onGenerate : onAuthRequired}
            disabled={generating || uploading || !sourceImage?.url || (userPresent && estimatedCostUsd === null)}
          >
            {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <WandSparkles className="h-4 w-4" />}
            {generating ? copy.generating : userPresent ? copy.generate : copy.generateLocked}
          </Button>
        </div>

        {error ? (
          <p role="alert" className="text-sm text-error">
            {error}
          </p>
        ) : null}
      </div>
    </Card>
  );
}
