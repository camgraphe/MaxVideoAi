'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MAX_STORABLE_TOPUP_CENTS, USD_TOPUP_TIERS } from '@/config/topupTiers';
import {
  createInitialTopupSelection,
  createReturnedTopupSelection,
} from '../_lib/billing-selection';
import { parseAmountToCents } from '../_lib/billing-utils';
import type { BillingCopy } from '../_lib/billing-copy';

type UseBillingTopupSelectionOptions = {
  copy: BillingCopy;
  formatUsdAmount: (amountCents: number) => string;
  initialTopupCents?: number;
};

export function useBillingTopupSelection({
  copy,
  formatUsdAmount,
  initialTopupCents,
}: UseBillingTopupSelectionOptions) {
  const initialSelection = useMemo(
    () => createInitialTopupSelection(initialTopupCents),
    [initialTopupCents]
  );
  const [customAmountInput, setCustomAmountInput] = useState(initialSelection.customAmountInput);
  const [customEditorOpen, setCustomEditorOpen] = useState(false);
  const [selectedTopupCents, setSelectedTopupCents] = useState(initialSelection.selectedTopupCents);
  const customAmountInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setSelectedTopupCents(initialSelection.selectedTopupCents);
    setCustomAmountInput(initialSelection.customAmountInput);
    setCustomEditorOpen(false);
  }, [initialSelection]);

  const customAmountCents = parseAmountToCents(customAmountInput);
  const selectedAmountTooLarge = selectedTopupCents > MAX_STORABLE_TOPUP_CENTS;
  const customAmountTooLarge = customAmountCents != null && customAmountCents > MAX_STORABLE_TOPUP_CENTS;
  let customAmountError = null;
  if (customAmountInput.trim()) {
    if (customAmountCents == null) customAmountError = copy.wallet.customInvalid;
    else if (customAmountTooLarge) customAmountError = copy.wallet.customTooLarge;
    else if (customAmountCents < 1000) customAmountError = copy.wallet.customMin;
  }
  const customAmountValid = customAmountCents != null && !customAmountError;
  const selectedPresetTier = USD_TOPUP_TIERS.find((entry) => entry.amountCents === selectedTopupCents) ?? null;
  const customAmountSelected =
    customAmountValid && selectedPresetTier == null && selectedTopupCents === customAmountCents;
  const customCardActive = customEditorOpen || customAmountSelected || selectedAmountTooLarge;
  const selectedTopupAmountLabel = formatUsdAmount(selectedTopupCents);

  const focusCustomAmountInput = useCallback(() => {
    window.setTimeout(() => {
      customAmountInputRef.current?.focus();
      customAmountInputRef.current?.select();
    }, 0);
  }, []);

  const openCustomAmountEditor = useCallback(() => {
    setCustomEditorOpen(true);
    focusCustomAmountInput();
  }, [focusCustomAmountInput]);

  const onCustomAmountInputChange = useCallback((value: string) => {
    // Editing an already applied custom amount must not unmount the input.
    setCustomEditorOpen(true);
    setCustomAmountInput(value);
  }, []);

  const applyCustomAmount = useCallback(() => {
    if (!customAmountValid || customAmountCents == null) return;
    setSelectedTopupCents(customAmountCents);
    setCustomEditorOpen(false);
  }, [customAmountCents, customAmountValid]);

  const handlePresetSelected = useCallback((amountCents: number) => {
    setSelectedTopupCents(amountCents);
    setCustomEditorOpen(false);
  }, []);

  const restoreTopupSelection = useCallback((amountCents: number | null) => {
    const returnedSelection = createReturnedTopupSelection(amountCents);
    if (!returnedSelection) return;
    setSelectedTopupCents(returnedSelection.selectedTopupCents);
    setCustomAmountInput(returnedSelection.customAmountInput);
    setCustomEditorOpen(false);
  }, []);

  return {
    applyCustomAmount,
    customAmountCents,
    customAmountError,
    customAmountInput,
    customAmountInputRef,
    customAmountValid,
    customCardActive,
    handlePresetSelected,
    onCustomAmountInputChange,
    openCustomAmountEditor,
    restoreTopupSelection,
    selectedAmountTooLarge,
    selectedTopupAmountLabel,
    selectedTopupCents,
  };
}
