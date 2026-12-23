'use client';
import {videoDurationPolicy,videoInheritsSourceFraming,videoSourceDurationLabel,videoModifySettingsCopy} from '@/lib/video-workflow-capabilities';

import clsx from 'clsx';
import { useMemo, type ReactNode } from 'react';
import type { EngineCaps, EngineModeUiCaps as CapabilityCaps, Mode } from '@/types/engines';
import { DEFAULT_CONTROLS_COPY, mergeControlsCopy } from '@/components/SettingsControls';
import { useI18n } from '@/lib/i18n/I18nProvider';
import { SelectMenu } from '@/components/ui/SelectMenu';
import { klingV45ResolutionChoice } from '@/lib/kling-v4-5-preview-controls';
import { formatCompactResolutionLabel, formatResolutionLabel } from '@/lib/resolution-labels';
import { seedanceEditSourceLabel } from '@/lib/seedance-edit-source-copy';
import { videoExtensionCopy } from '@/lib/video-extension';
import { parseDurationOptionValue, matchesDurationOptionValue } from '@/components/settings-controls/settings-control-duration';

interface CoreSettingsBarProps {
  density?: 'default' | 'workspace' | 'comparison';
  trailingControl?: ReactNode;
  engine: EngineCaps;
  mode: Mode;
  caps?: CapabilityCaps;
  iterations?: number;
  onIterationsChange?: (value: number) => void;
  durationSec: number;
  durationOption?: number | string | null;
  onDurationChange: (value: number | string) => void;
  numFrames?: number | null;
  onNumFramesChange?: (value: number) => void;
  resolution: string;
  resolutionDisplayLabel?: string;
  onResolutionChange: (value: string) => void;
  aspectRatio: string;
  onAspectRatioChange: (value: string) => void;
  fps: number;
  onFpsChange: (value: number) => void;
  showAudioControl?: boolean;
  audioEnabled?: boolean;
  onAudioChange?: (value: boolean) => void;
  audioControlDisabled?: boolean;
  audioControlNote?: string;
  showHdrControl?: boolean;
  hdrEnabled?: boolean;
  onHdrChange?: (value: boolean) => void;
  durationManaged?: boolean;
  durationManagedLabel?: string;
}

type CoreControlKind = 'duration' | 'resolution' | 'aspect' | 'audio' | 'iterations' | 'fps' | 'hdr';

function ControlIcon({ kind }: { kind: CoreControlKind }) {
  if (kind === 'duration') {
    return (
      <svg aria-hidden viewBox="0 0 20 20" className="h-4 w-4">
        <circle cx="10" cy="10" r="6.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
        <path d="M10 6.5v4l2.8 1.8" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  if (kind === 'resolution') {
    return (
      <svg aria-hidden viewBox="0 0 20 20" className="h-4 w-4">
        <rect x="3.5" y="4.5" width="13" height="11" rx="2.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
        <path d="M7 9.8h6" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    );
  }
  if (kind === 'aspect') {
    return (
      <svg aria-hidden viewBox="0 0 20 20" className="h-4 w-4">
        <rect x="3.5" y="5.5" width="13" height="9" rx="2.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
        <path d="M8 8v4m4-4v4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    );
  }
  if (kind === 'iterations') {
    return (
      <svg aria-hidden viewBox="0 0 20 20" className="h-4 w-4">
        <path
          d="M6 6.5h8a2.5 2.5 0 1 1 0 5H7.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="m9.2 8.8-2.7 2.7 2.7 2.7"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  if (kind === 'audio') {
    return (
      <svg aria-hidden viewBox="0 0 20 20" className="h-4 w-4">
        <path
          d="M4.5 11.8H7l4 3.2V5L7 8.2H4.5z"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M13.3 8a3.4 3.4 0 0 1 0 4"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
        <path
          d="M15.5 6.2a6 6 0 0 1 0 7.6"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      </svg>
    );
  }
  if (kind === 'fps') {
    return (
      <svg aria-hidden viewBox="0 0 20 20" className="h-4 w-4">
        <path
          d="M4 10h3l1.4-3.2L11 13l1.6-3H16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  if (kind === 'hdr') {
    return (
      <svg aria-hidden viewBox="0 0 20 20" className="h-4 w-4">
        <circle cx="10" cy="10" r="3.4" fill="none" stroke="currentColor" strokeWidth="1.5" />
        <path
          d="M10 2.8v2M10 15.2v2M17.2 10h-2M4.8 10h-2M15.1 4.9l-1.4 1.4M6.3 13.7l-1.4 1.4M15.1 15.1l-1.4-1.4M6.3 6.3 4.9 4.9"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      </svg>
    );
  }
  return (
    <svg aria-hidden viewBox="0 0 20 20" className="h-4 w-4">
      <path d="M5 11.5V8.2a5 5 0 0 1 10 0v3.3" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M5.2 12.5h-.7A1.5 1.5 0 0 1 3 11V9.8a1.5 1.5 0 0 1 1.5-1.5h.7v4.2Zm10.3 0h.7A1.5 1.5 0 0 0 17 11V9.8a1.5 1.5 0 0 0-1.5-1.5h-.7v4.2Z" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

function createInlineLabel(kind: CoreControlKind, label: string, compact: boolean, controlName: string, visibleName = false) {
  const showIcon = !compact || !['iterations', 'fps'].includes(kind);
  return (
    <span className={clsx('inline-flex h-4 items-center leading-none', compact ? 'gap-1.5' : 'gap-2')}>
      {showIcon ? <ControlIcon kind={kind} /> : null}
      <span className={visibleName ? undefined : 'sr-only'}>{controlName}: </span>
      <span className="block truncate leading-none">{label}</span>
    </span>
  );
}

function InlineSelectControl({
  kind,
  options,
  value,
  onChange,
  disabled,
  className,
  compact = false,
  comparison = false,
  action = false,
  controlLabel,
  readOnly = false,
  visibleName = false,
}: {
  kind: CoreControlKind;
  options: { value: string | number | boolean; label: string; disabled?: boolean }[];
  value: string | number | boolean;
  onChange: (value: string | number | boolean) => void;
  disabled?: boolean;
  className?: string;
  compact?: boolean;
  comparison?: boolean;
  action?: boolean;
  controlLabel?: string;
  readOnly?: boolean;
  visibleName?: boolean;
}) {
  const { t } = useI18n();
  const names = {duration:'Duration',resolution:'Resolution',aspect:'Format',audio:'Audio',iterations:'Outputs',fps:'Frame rate',hdr:'HDR'};
  const controlName = controlLabel ?? t(`workspace.header.controlLabels.${kind}`, names[kind]) ?? names[kind];
  if (!options.length) return null;
  if (readOnly) {
    const label = options.find(option => option.value === value)?.label ?? options[0].label;
    return <span className="inline-flex min-h-11 items-center gap-1.5 px-2.5 text-xs text-text-secondary sm:min-h-9" title={controlName}>
      {createInlineLabel(kind, label, compact, controlName, visibleName)}
    </span>;
  }
  return (
    <div className={clsx(compact ? 'min-w-0 flex-none' : 'min-w-0', action && 'app-output-count', className)}>
      <SelectMenu
        options={options.map((option) => ({
          ...option,
          label: createInlineLabel(kind, String(option.label), compact, controlName, visibleName),
        }))}
        value={value}
        onChange={onChange}
        disabled={disabled}
        className="min-w-0"
        buttonClassName={clsx(
          'min-h-0 rounded-full border-border bg-surface py-0 font-medium shadow-none dark:border-white/10 dark:bg-white/[0.07] dark:text-white/92 dark:hover:border-white/16 dark:hover:bg-white/[0.1]',
          action
            ? 'h-11 !min-w-0 border-brand !bg-[image:var(--brand-gradient)] px-2.5 text-[11px] !text-on-brand shadow-card'
            : compact ? '!min-h-11 sm:h-9 sm:!min-h-0 !min-w-0 gap-1.5 px-2.5 text-xs' : 'h-10 px-3 text-[12px]'
        )}
        menuPlacement={comparison ? 'auto' : 'top'}
        menuClassName={compact ? clsx('app-experience app-settings-menu', comparison && 'app-comparison-settings-menu !z-[140]') : undefined}
        portal={compact}
        hideChevron={compact && !comparison}
      />
    </div>
  );
}

const ITERATION_OPTIONS = [1, 2, 3, 4].map((value) => ({
  value,
  label: `${value}x`,
}));

export function CoreIterationsControl({
  density = 'default',
  iterations = 1,
  onIterationsChange,
  action = false,
}: {
  density?: 'default' | 'workspace' | 'comparison';
  iterations?: number;
  onIterationsChange: (value: number) => void;
  action?: boolean;
}) {
  return (
    <InlineSelectControl
      kind="iterations"
      options={ITERATION_OPTIONS}
      value={iterations}
      compact={density !== 'default' || action}
      comparison={density === 'comparison'}
      action={action}
      onChange={(value) => onIterationsChange(Number(value))}
    />
  );
}

export function CoreSettingsBar({
  density = 'default',
  trailingControl,
  engine,
  mode,
  caps,
  iterations = 1,
  onIterationsChange,
  durationSec,
  durationOption,
  onDurationChange,
  numFrames,
  onNumFramesChange,
  resolution,
  resolutionDisplayLabel,
  onResolutionChange,
  aspectRatio,
  onAspectRatioChange,
  fps,
  onFpsChange,
  showAudioControl = false,
  audioEnabled,
  onAudioChange,
  audioControlDisabled = false,
  audioControlNote,
  showHdrControl = false,
  hdrEnabled = false,
  onHdrChange,
  durationManaged = false,
  durationManagedLabel,
}: CoreSettingsBarProps) {
  const { t, locale } = useI18n();
  const extensionWorkflow = mode === 'extend';
  const modifyWorkflow = mode === 'v2v';
  const modifyCopy = videoModifySettingsCopy(locale);
  const extensionCopy = videoExtensionCopy(locale);
  const sourceDuration = videoDurationPolicy(engine,mode,caps)==='source_video';
  const inheritsSourceVideo = engine.modeAvailability?.[mode]?.inheritsSourceVideo === true;
  const workspaceDensity = density !== 'default';
  const comparisonDensity = density === 'comparison';
  const localizedControls = t('workspace.generate.controls', DEFAULT_CONTROLS_COPY) as
    | Partial<typeof DEFAULT_CONTROLS_COPY>
    | undefined;
  const controlsCopy = useMemo(() => mergeControlsCopy(localizedControls), [localizedControls]);
  const frameOptions = useMemo(() => (caps?.frames && caps.frames.length ? caps.frames : null), [caps?.frames]);
  const enumeratedDurationOptions = useMemo(() => {
    if (!caps?.duration) return null;
    if ('options' in caps.duration) {
      return caps.duration.options.map(parseDurationOptionValue).filter((entry) => entry.value > 0 || entry.raw === 'auto');
    }
    return null;
  }, [caps]);
  const durationRange = useMemo(() => {
    if (!caps?.duration) return null;
    return 'min' in caps.duration ? caps.duration : null;
  }, [caps]);

  const isLtxFastLong = (engine.id === 'ltx-2-fast' || engine.id === 'ltx-2-3-fast') && durationSec > 10;
  const resolutionOptions = useMemo(() => {
    const base = extensionWorkflow ? caps?.resolution ?? [] : caps?.resolution?.length ? caps.resolution : engine.resolutions;
    if (isLtxFastLong) return base.filter((value) => value === '1080p');
    return base;
  }, [caps?.resolution, engine.resolutions, isLtxFastLong, extensionWorkflow]);

  const aspectOptions = useMemo(() => {
    if (caps) {
      if (caps.aspectRatio && caps.aspectRatio.length) return caps.aspectRatio;
      return [];
    }
    return engine.aspectRatios;
  }, [caps, engine.aspectRatios]);
  const fpsOptions = useMemo(() => {
    const base = Array.isArray(caps?.fps)
      ? caps.fps
      : typeof caps?.fps === 'number'
        ? [caps.fps]
        : engine.fps;
    if (isLtxFastLong) return base.filter((value) => value === 25);
    return base;
  }, [caps?.fps, engine.fps, isLtxFastLong]);
  const resolvedDurationManagedLabel = sourceDuration ? (inheritsSourceVideo ? durationManagedLabel ?? seedanceEditSourceLabel(undefined,locale) : videoSourceDurationLabel(locale)) : durationManagedLabel ?? (inheritsSourceVideo ? seedanceEditSourceLabel(undefined, locale) : controlsCopy.duration.managed);

  const durationOptions =
    frameOptions && frameOptions.length
      ? frameOptions.map((option) => ({
          value: option,
          label: (controlsCopy.frames.unit ?? '{count} frames').replace('{count}', String(option)),
        }))
      : enumeratedDurationOptions?.map((option) => ({
          value: option.raw,
          label: option.label,
        })) ?? [];

  const durationValue = frameOptions && frameOptions.length
    ? numFrames ?? frameOptions[0]
    : enumeratedDurationOptions && enumeratedDurationOptions.length
      ? enumeratedDurationOptions.find((option) => matchesDurationOptionValue(option, durationOption, durationSec))?.raw ?? enumeratedDurationOptions[0].raw
      : durationSec;

  const resolutionOptionsList = resolutionOptions.map((option) => {
    const resolutionCopy = controlsCopy.resolution;
    const optionKey = String(option);
    const takeLabel = klingV45ResolutionChoice(engine.id, optionKey, locale);
    if (takeLabel) return { value: option, label: takeLabel };
    const baseMap: Record<string, string> = {
      '512P': '512P',
      '768P': '768P',
      '720p': `720p ${resolutionCopy.hd}`,
      '1080p': `1080p ${resolutionCopy.fullHd}`,
      '1080P': `1080P ${resolutionCopy.fullHd}`,
      '4k': `4K ${resolutionCopy.ultraHd}`,
      auto: resolutionCopy.auto,
    };
    const formattedResolution = formatResolutionLabel(engine.id, optionKey);
    let label = baseMap[optionKey] ?? optionKey;
    if (formattedResolution !== optionKey) {
      label = formattedResolution;
    }
    if (workspaceDensity) {
      label = formatCompactResolutionLabel(label);
    } else if (engine.id.includes('pro') && resolutionCopy.proSuffix) {
      label = `${label} ${resolutionCopy.proSuffix}`;
    }
    return { value: option, label: optionKey === resolution && resolutionDisplayLabel ? resolutionDisplayLabel : label };
  });

  const aspectOptionsList = aspectOptions.map((option) => {
    const labels: Record<string, string> = {
      auto: controlsCopy.aspect.options.auto,
      source: controlsCopy.aspect.options.source,
      custom: controlsCopy.aspect.options.custom,
    };
    return { value: option, label: labels[String(option)] ?? String(option) };
  });

  const resolutionLocked = Boolean(caps?.resolutionLocked);
  const showResolutionControl = resolutionOptions.length > 0;
  const showAspectControl = aspectOptions.length > 0;
  const showFpsControl = (fpsOptions.length > 1 || isLtxFastLong) && (!(extensionWorkflow || modifyWorkflow) || caps?.fps !== undefined);
  const modeCanExposeNativeAudio = caps?.audioToggle ?? true;
  const audioIncluded = Boolean(engine.audio) && mode !== 'r2v' && !showAudioControl && modeCanExposeNativeAudio;
  const showAudioInlineControl = (showAudioControl || audioIncluded) && (!(extensionWorkflow || modifyWorkflow) || caps?.audioToggle === true);
  const audioSelectLocked = audioIncluded || !showAudioControl || audioControlDisabled;
  const audioValue = audioIncluded ? true : showAudioControl ? Boolean(audioEnabled) : false;
  const audioOptions = [
    { value: true, label: controlsCopy.audio.on },
    { value: false, label: controlsCopy.audio.off },
  ];
  const hdrOptions = [
    { value: false, label: 'HDR off' },
    { value: true, label: 'HDR' },
  ];
  const fpsOptionsList = fpsOptions.map((option) => ({
    value: option,
    label: (controlsCopy.fpsSuffix ?? '{value} fps').replace('{value}', String(option)),
  }));
  const audioNotice = audioIncluded ? null : audioControlNote ?? null;
  const durationRangeOptions = durationRange
    ? Array.from({ length: engine.maxDurationSec - durationRange.min + 1 }, (_, index) => {
        const value = durationRange.min + index;
        return { value, label: `${value}s` };
      })
    : [];

  return (
    <div className="min-w-0 flex-1 space-y-2">
      <div
        data-settings-density={density}
        className={clsx(
          'flex items-center',
          workspaceDensity ? 'w-full flex-wrap gap-1.5' : 'flex-wrap gap-2'
        )}
      >
        {durationManaged || sourceDuration ? (
          <div
            className={clsx(
              'inline-flex items-center rounded-full border border-dashed border-border bg-surface-glass-60 font-semibold uppercase tracking-micro text-text-muted',
              workspaceDensity ? 'h-9 px-2.5 text-[11px]' : 'min-h-[40px] px-3 text-[11px]'
            )}
            title={resolvedDurationManagedLabel}
          >
            {resolvedDurationManagedLabel}
          </div>
        ) : frameOptions || (enumeratedDurationOptions && enumeratedDurationOptions.length) ? (
          <InlineSelectControl
            kind="duration"
            controlLabel={extensionWorkflow ? extensionCopy.duration : modifyWorkflow ? modifyCopy.duration : undefined}
            visibleName={modifyWorkflow}
            readOnly={(extensionWorkflow || modifyWorkflow) && durationOptions.length === 1}
            options={durationOptions}
            value={durationValue}
            compact={workspaceDensity}
            comparison={comparisonDensity}
            onChange={(value) => {
              if (frameOptions && frameOptions.length) {
                onNumFramesChange?.(Number(value));
                return;
              }
              onDurationChange(value as number | string);
            }}
          />
        ) : durationRange ? (
          <InlineSelectControl
            kind="duration"
            controlLabel={extensionWorkflow ? extensionCopy.duration : modifyWorkflow ? modifyCopy.duration : undefined}
            visibleName={modifyWorkflow}
            options={durationRangeOptions}
            value={durationSec}
            compact={workspaceDensity}
            comparison={comparisonDensity}
            onChange={(value) => onDurationChange(Number(value))}
          />
        ) : null}

        {showResolutionControl ? (
          <InlineSelectControl
            kind="resolution"
            readOnly={(extensionWorkflow || modifyWorkflow) && (resolutionLocked || resolutionOptionsList.length === 1)}
            options={resolutionOptionsList}
            value={resolution}
            compact={workspaceDensity}
            comparison={comparisonDensity}
            onChange={(value) => onResolutionChange(String(value))}
            disabled={resolutionLocked}
          />
        ) : null}

        {showHdrControl ? (
          <InlineSelectControl
            kind="hdr"
            options={hdrOptions}
            value={Boolean(hdrEnabled)}
            compact={workspaceDensity}
            comparison={comparisonDensity}
            onChange={(value) => onHdrChange?.(value === true || value === 'true' || value === 1)}
            disabled={typeof onHdrChange !== 'function'}
          />
        ) : null}

        {showAspectControl && !videoInheritsSourceFraming(engine,mode) ? (
          <InlineSelectControl
            kind="aspect"
            controlLabel={modifyWorkflow ? modifyCopy.format : undefined}
            visibleName={modifyWorkflow}
            readOnly={(extensionWorkflow || modifyWorkflow) && aspectOptionsList.length === 1}
            options={aspectOptionsList}
            value={aspectRatio}
            compact={workspaceDensity}
            comparison={comparisonDensity}
            onChange={(value) => onAspectRatioChange(String(value))}
          />
        ) : null}

        {showFpsControl ? (
          <InlineSelectControl
            kind="fps"
            options={fpsOptionsList}
            value={fps}
            compact={workspaceDensity}
            comparison={comparisonDensity}
            onChange={(value) => onFpsChange(Number(value))}
          />
        ) : null}

        {showAudioInlineControl ? (
          <InlineSelectControl
            kind="audio"
            controlLabel={modifyWorkflow ? modifyCopy.audio : undefined}
            visibleName={modifyWorkflow}
            readOnly={(extensionWorkflow || modifyWorkflow) && audioSelectLocked}
            options={audioOptions}
            value={audioValue}
            compact={workspaceDensity}
            comparison={comparisonDensity}
            onChange={(value) => {
              if (audioSelectLocked || typeof onAudioChange !== 'function') return;
              onAudioChange(Boolean(value));
            }}
            disabled={audioSelectLocked}
          />
        ) : null}

        {onIterationsChange ? (
          <CoreIterationsControl
            density={density}
            iterations={iterations}
            onIterationsChange={onIterationsChange}
          />
        ) : null}
        {trailingControl}
      </div>
      {audioNotice || isLtxFastLong ? (
        <div className="flex flex-wrap items-center gap-3 text-[11px] text-text-muted">
          {audioNotice ? (
            <span className="inline-flex items-center gap-2 rounded-full border border-hairline bg-surface-2 px-3 py-1 font-semibold">
              <span className="h-1.5 w-1.5 rounded-full bg-current opacity-70" />
              <span>{audioNotice}</span>
            </span>
          ) : null}
          {isLtxFastLong ? (
            <span>
              LTX Fast: durations above 10s are limited to 1080p / 25 fps.
            </span>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
