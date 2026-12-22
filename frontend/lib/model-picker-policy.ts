import { isEngineModeRuntimeAvailable } from '@/lib/engine-mode-availability';
import policy from '@/config/agent-model-editorial-policy.json';
import { getRuntimeModelById } from '@/config/model-runtime';
import type { EngineCaps, Mode } from '@/types/engines';

export type PickerGroup = { group: 'quality' | 'balanced' | 'budget'; ids: string[] };

type Audience = 'workspace' | 'assistant';

/** Match the compact selector even before the full lazy catalogue arrives. */
export function hasPickerLaunchBadge(engineId: string): boolean {
  const runtime = getRuntimeModelById(engineId);
  return Boolean(runtime?.lifecycle === 'current' && runtime.publication.app.published
    && runtime.publication.app.launchBadge === 'new');
}

/** Editorial projection only: identities and admission continue to belong to the registry. */
export function getPickerRecommendations(engines: EngineCaps[], mode: Mode, audience: Audience = 'workspace'): PickerGroup[] {
  const eligible = new Set(engines.filter(engine => {
    const runtime = getRuntimeModelById(engine.id);
    return engine.availability !== 'paused' && engine.modes.includes(mode) && isEngineModeRuntimeAvailable(engine, mode)
      && (!runtime || (runtime.lifecycle === 'current' && runtime.publication.app.published));
  }).map(engine => engine.id));
  return pickerGroupsForEligibleIds(eligible, mode, audience);
}

/** Only intersects the authored list with exact IDs already certified for this mode. */
function pickerGroupsForEligibleIds(eligible: ReadonlySet<string>, mode: string, audience: Audience): PickerGroup[] {
  const { modify, image } = policy.workspaceSelection;
  const { create } = audience === 'assistant' ? policy.assistantSelection : policy.workspaceSelection;
  const selection = mode === 't2i' || mode === 'i2i' ? image
    : mode === 'v2v' ? modify
    : mode === 't2v' || mode === 'i2v' || mode === 'ref2v' || mode === 'fl2v' ? create
    : [];
  return selection.flatMap(entry => {
    const ids = entry.ids.filter(id => eligible.has(id));
    return ids.length ? [{ group: entry.group as PickerGroup['group'], ids }] : [];
  });
}

/** Assistant suggestions keep their own review date when a workspace release changes the menu. */
export function currentWorkspaceOrder(eligible: ReadonlySet<string>, mode: string, asOf = new Date()): string[] {
  const ageDays = (asOf.getTime() - Date.parse(policy.assistantSelection.reviewedAt)) / 86_400_000;
  if (!Number.isFinite(ageDays) || ageDays < 0 || ageDays >= policy.reviewAfterDays) return [];
  return pickerGroupsForEligibleIds(eligible, mode, 'assistant').filter(group => group.group !== 'budget').flatMap(group => group.ids);
}
