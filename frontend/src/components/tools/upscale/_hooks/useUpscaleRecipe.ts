'use client';
import { useMemo, useRef, useState } from 'react';
import { getUpscaleToolEngine, listUpscaleToolEngines } from '@/config/tools-upscale-engines';
import { parseUpscaleSettings } from '@/lib/toolbox/quick-settings';
import type { UpscaleMediaType, UpscaleMode, UpscaleOutputFormat, UpscaleTargetResolution, UpscaleToolEngineDefinition } from '@/types/tools-upscale';
import { useToolGuestSettings } from '../../useToolGuestSettings';

export function useUpscaleRecipe(initialKind: UpscaleMediaType, owner: string | undefined, authLoading: boolean, initialFactor?: 2 | 4) {
  const initial = getUpscaleToolEngine(undefined, initialKind);
  const [mediaType, setMediaType] = useState(initialKind);
  const [engineId, setEngineId] = useState(initial.id);
  const [mode, setMode] = useState<UpscaleMode>(initialFactor ? 'factor' : initial.defaultMode);
  const [upscaleFactor, setUpscaleFactor] = useState(initialFactor ?? initial.defaultUpscaleFactor);
  const [targetResolution, setTargetResolution] = useState<UpscaleTargetResolution>(initial.defaultTargetResolution ?? '1080p');
  const [outputFormat, setOutputFormat] = useState<UpscaleOutputFormat>(initial.defaultOutputFormat);
  const engines = useMemo(() => listUpscaleToolEngines(mediaType), [mediaType]);
  const engine = useMemo(() => engines.find(entry => entry.id === engineId) ?? engines[0], [engineId, engines]);
  const continued = useRef(Boolean(initialFactor));

  useToolGuestSettings({
    surface: '/app/tools/upscale', owner, skip: authLoading,
    build: () => ({ mediaType, engineId, mode, factor: upscaleFactor, targetResolution, outputFormat }),
    parse: value => parseUpscaleSettings(value, mediaType),
    restore: value => {
      continued.current = true;
      setEngineId(value.engineId);
      setMode(value.mode);
      setUpscaleFactor(value.factor);
      setTargetResolution(value.targetResolution);
      setOutputFormat(value.outputFormat);
    },
  });

  function selectRecipe(next: UpscaleToolEngineDefinition) {
    if (next.retired) return;
    setMediaType(next.mediaType);
    setEngineId(next.id);
    setMode(next.defaultMode);
    setUpscaleFactor(next.defaultUpscaleFactor);
    setTargetResolution(next.defaultTargetResolution ?? '1080p');
    setOutputFormat(next.defaultOutputFormat);
  }
  return {
    mediaType, setMediaType, engineId, setEngineId, mode, setMode, upscaleFactor, setUpscaleFactor,
    targetResolution, setTargetResolution, outputFormat, setOutputFormat, engines, engine, continued, selectRecipe,
  };
}
