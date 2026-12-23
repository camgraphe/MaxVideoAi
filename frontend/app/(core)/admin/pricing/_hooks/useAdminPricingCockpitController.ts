'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import useSWR from 'swr';
import { audioPolicyAction } from '../_lib/audio-policy';

import type { PricingChangeEvent, PricingChangePreview } from '@/lib/admin/pricing-change-contract';
import {
  buildPricingPolicyProposal,
  createPricingPolicyDraft,
  filterPricingPolicyRows,
  pricingPolicyProposalSelectorKey,
  pricingPolicyRowKey,
  reconcilePricingPolicySelection,
  type PricingCockpitError,
  type PricingCockpitFilters,
  type PricingCockpitOperationalWarning,
  type PricingConfirmApiResponse,
  type PricingHistoryApiResponse,
  type PricingInventoryApiResponse,
  type PricingPolicyDraft,
  type PricingPolicyProposal,
  type PricingPreviewApiResponse,
} from '../_lib/pricing-cockpit-view-model';

export const PRICING_INVENTORY_ENDPOINT = '/api/admin/pricing/inventory';
export const PRICING_HISTORY_ENDPOINT = '/api/admin/pricing/history?limit=100';
export const PRICING_PREVIEW_ENDPOINT = '/api/admin/pricing/preview';
export const PRICING_CONFIRM_ENDPOINT = '/api/admin/pricing/confirm';

async function apiFetcher<T>(url: string): Promise<T> {
  const response = await fetch(url, { cache: 'no-store' });
  const body = await response.json().catch(() => null);
  if (!response.ok || !body) throw toCockpitError(body, 'Unable to load pricing policy.');
  return body as T;
}

function toCockpitError(value: unknown, fallback: string): PricingCockpitError {
  if (value && typeof value === 'object') {
    const body = value as { error?: unknown; message?: unknown };
    return {
      code: typeof body.error === 'string' ? body.error : 'request_failed',
      message: typeof body.message === 'string' ? body.message : fallback,
    };
  }
  return { code: 'request_failed', message: fallback };
}

async function postJson<T>(url: string, payload: unknown, fallback: string): Promise<T> {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const body = await response.json().catch(() => null);
  if (!response.ok || !body || body.ok !== true) throw toCockpitError(body, fallback);
  return body as T;
}

export function useAdminPricingCockpitController() {
  const inventoryQuery = useSWR<PricingInventoryApiResponse>(PRICING_INVENTORY_ENDPOINT, apiFetcher);
  const historyQuery = useSWR<PricingHistoryApiResponse>(PRICING_HISTORY_ENDPOINT, apiFetcher);
  const refreshInventory = inventoryQuery.mutate;
  const refreshHistory = historyQuery.mutate;
  const [filters, setFilterState] = useState<PricingCockpitFilters>({ query: '', source: 'all', status: 'all' });
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [draft, setDraft] = useState<PricingPolicyDraft | null>(null);
  const [draftSelectionKey, setDraftSelectionKey] = useState<string | null>(null);
  const [scopeToSelector, setScopeToSelector] = useState(false);
  const [preview, setPreview] = useState<PricingChangePreview | null>(null);
  const [previewProposal, setPreviewProposal] = useState<PricingPolicyProposal | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<PricingCockpitError | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [postCommitWarning, setPostCommitWarning] = useState<PricingCockpitOperationalWarning | null>(null);
  const refreshLocked = previewing || confirming || Boolean(preview);
  const interactionLocked = refreshLocked || Boolean(postCommitWarning);

  // SWR may retain a previous response after an auth or network error. Never show
  // that cached response as the current commercial policy.
  const inventory = !inventoryQuery.error && inventoryQuery.data?.ok ? inventoryQuery.data.inventory : null;
  const history = !historyQuery.error && historyQuery.data?.ok ? historyQuery.data.events : [];
  const rows = useMemo(() => inventory?.rows ?? [], [inventory]);
  const filteredRows = useMemo(() => filterPricingPolicyRows(rows, filters), [filters, rows]);
  const selectedRow = useMemo(
    () => filteredRows.find((row) => pricingPolicyRowKey(row) === selectedKey) ?? null,
    [filteredRows, selectedKey]
  );
  const activeDraft = selectedKey === draftSelectionKey ? draft : null;

  useEffect(() => {
    if (interactionLocked) return;
    const nextSelection = reconcilePricingPolicySelection(filteredRows, selectedKey);
    if (nextSelection !== selectedKey) setSelectedKey(nextSelection);
  }, [filteredRows, interactionLocked, selectedKey]);

  useEffect(() => {
    if (!selectedRow || selectedKey === draftSelectionKey) return;
    setDraft(createPricingPolicyDraft(selectedRow, scopeToSelector));
    setDraftSelectionKey(selectedKey);
  }, [draftSelectionKey, selectedKey, selectedRow, scopeToSelector]);

  const selectRow = useCallback((key: string, scoped = false) => {
    if (interactionLocked) return;
    setError(null);
    setNotice(null);
    setSelectedKey(key);
    setScopeToSelector(scoped);
    setDraftSelectionKey(null);
  }, [interactionLocked]);
  const setFilters = useCallback((nextFilters: PricingCockpitFilters) => {
    if (interactionLocked) return;
    setFilterState(nextFilters);
  }, [interactionLocked]);
  const updateDraft = useCallback((field: keyof PricingPolicyDraft, value: string) => {
    if (interactionLocked) return;
    setDraft((current) => current ? { ...current, [field]: value } : current);
    setNotice(null);
  }, [interactionLocked]);

  const audioAction = useMemo(() => audioPolicyAction(inventory), [inventory]);
  const openPreview = useCallback(async (kind: 'save' | 'delete' | 'audio' = 'save') => {
    if (interactionLocked) return;
    try {
      let proposal: PricingPolicyProposal;
      if (kind === 'audio') {
        if (audioAction?.kind !== 'preview') return;
        proposal = audioAction.proposal;
      } else {
        if (!selectedRow || !activeDraft) return;
        if (kind === 'delete' && activeDraft.id !== selectedRow.databaseOverride?.id) return;
        proposal = kind === 'delete'
          ? { operation: 'delete', targetId: selectedRow.databaseOverride?.id ?? '' }
          : buildPricingPolicyProposal(selectedRow, activeDraft);
      }
      setPreviewing(true);
      setError(null);
      setNotice(null);
      if (proposal.operation === 'delete' && !proposal.targetId) {
        throw new Error('Only database overrides can be deleted.');
      }
      const response = await postJson<PricingPreviewApiResponse>(
        PRICING_PREVIEW_ENDPOINT,
        proposal,
        'Unable to preview this pricing change.'
      );
      if (!response.ok) throw toCockpitError(response, 'Unable to preview this pricing change.');
      setPreviewProposal(proposal);
      setPreview(response.preview);
    } catch (caught) {
      setError(caught && typeof caught === 'object' && 'code' in caught
        ? caught as PricingCockpitError
        : { code: 'invalid_draft', message: caught instanceof Error ? caught.message : 'Invalid pricing draft.' });
    } finally {
      setPreviewing(false);
    }
  }, [activeDraft, audioAction, interactionLocked, selectedRow]);

  const previewRollback = useCallback((event: PricingChangeEvent) => {
    if (interactionLocked) return;
    void (async () => {
      setPreviewing(true);
      setError(null);
      setNotice(null);
      try {
        const proposal: PricingPolicyProposal = {
          operation: 'rollback', targetId: event.targetId, eventId: event.id,
        };
        const response = await postJson<PricingPreviewApiResponse>(
          PRICING_PREVIEW_ENDPOINT,
          proposal,
          'Unable to preview this pricing rollback.'
        );
        if (!response.ok) throw toCockpitError(response, 'Unable to preview this pricing rollback.');
        setPreviewProposal(proposal);
        setPreview(response.preview);
      } catch (caught) {
        setError(caught && typeof caught === 'object' && 'code' in caught
          ? caught as PricingCockpitError
          : { code: 'request_failed', message: caught instanceof Error ? caught.message : 'Unable to preview rollback.' });
      } finally {
        setPreviewing(false);
      }
    })();
  }, [interactionLocked]);

  const cancelPreview = useCallback(() => {
    if (confirming) return;
    setPreview(null);
    setPreviewProposal(null);
  }, [confirming]);

  const confirmPreview = useCallback(async () => {
    if (!preview || !previewProposal) return;
    const nextSelectionKey = pricingPolicyProposalSelectorKey(previewProposal);
    setConfirming(true);
    setError(null);
    let confirmation: Extract<PricingConfirmApiResponse, { ok: true }>['confirmation'];
    try {
      const response = await postJson<PricingConfirmApiResponse>(
        PRICING_CONFIRM_ENDPOINT,
        { proposal: previewProposal, previewFingerprint: preview.previewFingerprint },
        'Unable to apply this pricing change.'
      );
      if (!response.ok) throw toCockpitError(response, 'Unable to apply this pricing change.');
      confirmation = response.confirmation;
      if (!confirmation.committed) throw new Error('Pricing change was not committed.');
    } catch (caught) {
      setError(caught && typeof caught === 'object' && 'code' in caught
        ? caught as PricingCockpitError
        : { code: 'request_failed', message: caught instanceof Error ? caught.message : 'Unable to apply change.' });
      setConfirming(false);
      return;
    }

    setPreview(null);
    setPreviewProposal(null);
    setSelectedKey(null);
    setDraft(null);
    setDraftSelectionKey(null);
    setNotice(
      confirmation.operationalWarnings.length
        ? `Règle tarifaire appliquée. ${confirmation.operationalWarnings.map((warning) => warning.message).join(' ')}`
        : 'Règle tarifaire appliquée.'
    );
    try {
      const [refreshedInventory, refreshedHistory] = await Promise.all([refreshInventory(), refreshHistory()]);
      if (!refreshedInventory?.ok || !refreshedHistory?.ok) {
        throw new Error('Pricing policy refresh returned no authoritative server data.');
      }
      const refreshedRows = refreshedInventory.inventory.rows;
      const desiredKey = nextSelectionKey && refreshedRows.some((row) => pricingPolicyRowKey(row) === nextSelectionKey)
        ? nextSelectionKey
        : reconcilePricingPolicySelection(refreshedRows, null);
      if (nextSelectionKey) setFilterState({ query: '', source: 'all', status: 'all' });
      setSelectedKey(desiredKey);
    } catch {
      setPostCommitWarning({
        code: 'post_commit_refresh_failed',
        message: 'Pricing policy change was committed, but refreshing the local view failed. Refresh manually before making another change.',
      });
    }
    setConfirming(false);
  }, [preview, previewProposal, refreshHistory, refreshInventory]);

  const refresh = useCallback(async () => {
    if (refreshLocked) return;
    setError(null);
    try {
      const [refreshedInventory, refreshedHistory] = await Promise.all([refreshInventory(), refreshHistory()]);
      if (!refreshedInventory?.ok || !refreshedHistory?.ok) {
        throw new Error('Pricing policy refresh returned no authoritative server data.');
      }
      const refreshedRows = filterPricingPolicyRows(refreshedInventory.inventory.rows, filters);
      setSelectedKey(reconcilePricingPolicySelection(refreshedRows, selectedKey));
      setDraft(null);
      setDraftSelectionKey(null);
      setPostCommitWarning(null);
    } catch (caught) {
      setError(toCockpitError(caught, 'Unable to refresh pricing policy.'));
    }
  }, [filters, refreshHistory, refreshInventory, refreshLocked, selectedKey]);

  const fetchError = inventoryQuery.error
    ? toCockpitError(inventoryQuery.error, 'Unable to load pricing policy.')
    : historyQuery.error
      ? toCockpitError(historyQuery.error, 'Unable to load pricing history.')
      : null;

  return {
    inventory,
    history,
    filters,
    setFilters,
    rows: filteredRows,
    selectedKey,
    selectedRow,
    selectRow,
    draft: activeDraft,
    updateDraft,
    preview,
    previewing,
    confirming,
    interactionLocked,
    openPreview,
    audioAction,
    previewRollback,
    cancelPreview,
    confirmPreview,
    refresh,
    loading: inventoryQuery.isLoading,
    historyLoading: historyQuery.isLoading,
    refreshing: inventoryQuery.isValidating || historyQuery.isValidating,
    error: error ?? (postCommitWarning ? null : fetchError),
    notice,
    postCommitWarning,
    refreshLocked,
  };
}
