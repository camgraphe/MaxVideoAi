import { useEffect, useMemo, useState } from 'react';
import type { EngineCaps } from '@/types/engines';
import {
  compareEnginesByCataloguePriority,
  compareEnginesByDefaultPriority,
  buildEngineFamilyGroups,
  ENGINE_LEGACY_STORAGE_KEY,
  ensureEngineRegistryMeta,
  getCachedEngineRegistryMeta,
  getEngineSelectAppMetadata,
  type EngineScoreMap,
} from './engine-select-helpers';
import type { EngineRegistryMeta } from './engine-select-types';

type UseEngineSelectRegistryArgs = {
  browseOpen: boolean;
  engineId: string;
  engineScores?: EngineScoreMap;
  engines: EngineCaps[];
  open: boolean;
};

export function useEngineSelectRegistry({
  browseOpen,
  engineId,
  engineScores,
  engines,
  open,
}: UseEngineSelectRegistryArgs) {
  const [registryMeta, setRegistryMeta] = useState<EngineRegistryMeta | null>(() => getCachedEngineRegistryMeta());
  const [showLegacy, setShowLegacy] = useState(false);
  const [legacyHydrated, setLegacyHydrated] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const stored = window.localStorage.getItem(ENGINE_LEGACY_STORAGE_KEY);
      if (stored === 'true') {
        setShowLegacy(true);
      }
    } catch {
      // ignore storage failures
    } finally {
      setLegacyHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!legacyHydrated) return;
    try {
      window.localStorage.setItem(ENGINE_LEGACY_STORAGE_KEY, showLegacy ? 'true' : 'false');
    } catch {
      // ignore storage failures
    }
  }, [legacyHydrated, showLegacy]);

  const availableEngines = useMemo(() => {
    const sorted = engines.slice();
    sorted.sort((a, b) => compareEnginesByDefaultPriority(a, b, registryMeta, undefined, engineScores));
    return sorted.filter((entry) => entry.availability !== 'paused');
  }, [engineScores, engines, registryMeta]);

  const selectedEngine = useMemo(() => {
    const candidate = availableEngines.find((entry) => entry.id === engineId);
    return candidate ?? availableEngines[0] ?? engines[0];
  }, [availableEngines, engineId, engines]);

  const selectedMeta = useMemo(
    () => (selectedEngine ? registryMeta?.meta.get(selectedEngine.id) : undefined),
    [registryMeta, selectedEngine]
  );

  const visibleEngines = useMemo(() => {
    return buildEngineFamilyGroups({ engines: availableEngines, engineScores, registryMeta,
      selectedEngineId: selectedEngine?.id, showLegacy }).flatMap(group => group.engines);
  }, [availableEngines, engineScores, registryMeta, selectedEngine, showLegacy]);

  const hasLegacyEngines = useMemo(
    () => availableEngines.some((engine) => Boolean(registryMeta?.meta.get(engine.id)?.isLegacy)),
    [availableEngines, registryMeta]
  );

  const variantEngines = useMemo(() => {
    if (!selectedEngine) return [];
    const selectedVariantGroup = getEngineSelectAppMetadata(selectedEngine.id, registryMeta)?.variantGroup;
    if (selectedVariantGroup) {
      return availableEngines
        .filter((entry) => getEngineSelectAppMetadata(entry.id, registryMeta)?.variantGroup === selectedVariantGroup)
        .sort((a, b) => compareEnginesByCataloguePriority(a, b, registryMeta, undefined, engineScores));
    }
    return [];
  }, [availableEngines, engineScores, registryMeta, selectedEngine]);

  useEffect(() => {
    if (registryMeta) return;
    if (typeof window === 'undefined') return;
    let active = true;
    const timer = window.setTimeout(() => {
      ensureEngineRegistryMeta()
        .then((meta) => {
          if (active) setRegistryMeta(meta);
        })
        .catch(() => undefined);
    }, 1200);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [registryMeta]);

  useEffect(() => {
    if (registryMeta) return;
    if (!open && !browseOpen) return;
    let active = true;
    ensureEngineRegistryMeta()
      .then((meta) => {
        if (active) setRegistryMeta(meta);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [browseOpen, open, registryMeta]);

  return {
    availableEngines,
    hasLegacyEngines,
    registryMeta,
    selectedEngine,
    selectedMeta,
    setShowLegacy,
    showLegacy,
    showVariantSelector: variantEngines.length > 1,
    variantEngines,
    visibleEngines,
  };
}
