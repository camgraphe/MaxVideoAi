'use client';

import {
  useCallback,
  useEffect,
  useRef,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  'summary',
  'audio[controls]',
  'video[controls]',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

type UseAccessibleModalOptions = {
  enabled?: boolean;
  onClose: () => void;
  closeDisabled?: boolean;
};

type ResolveModalTabTargetInput = {
  activeIndex: number;
  focusableCount: number;
  shiftKey: boolean;
  activeInside: boolean;
};

type ResolveModalFocusRecoveryTargetInput = {
  activeIndex: number;
  closeDisabled: boolean;
  focusableCount: number;
};

export function resolveModalTabTarget({
  activeIndex,
  focusableCount,
  shiftKey,
  activeInside,
}: ResolveModalTabTargetInput): number | null {
  if (focusableCount <= 0) return -1;
  if (!activeInside || activeIndex === -1) return shiftKey ? focusableCount - 1 : 0;
  if (shiftKey && activeIndex === 0) return focusableCount - 1;
  if (!shiftKey && activeIndex === focusableCount - 1) return 0;
  return null;
}

export function resolveModalFocusRecoveryTarget({
  activeIndex,
  closeDisabled,
  focusableCount,
}: ResolveModalFocusRecoveryTargetInput): number | null {
  if (!closeDisabled || activeIndex >= 0) return null;
  return focusableCount > 0 ? 0 : -1;
}

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (element) => !element.matches(':disabled') && element.getAttribute('aria-hidden') !== 'true' && element.tabIndex >= 0 && element.getClientRects().length > 0
  );
}

export function useAccessibleModal<T extends HTMLElement = HTMLDivElement>({
  onClose,
  closeDisabled = false,
  enabled = true,
}: UseAccessibleModalOptions) {
  const dialogRef = useRef<T>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!enabled) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    const root = document.documentElement;
    const previousMarginRight = root.style.marginRight;
    const previousWidth = root.getBoundingClientRect().width;
    document.body.style.overflow = 'hidden';
    // Reserve only the width actually released by the scrollbar. A stable CSS
    // gutter can already do this; custom macOS scrollbars may still release it.
    const releasedGutter = root.getBoundingClientRect().width - previousWidth;
    if (releasedGutter > 0) {
      const marginRight = Number.parseFloat(window.getComputedStyle(root).marginRight) || 0;
      root.style.marginRight = `${marginRight + releasedGutter}px`;
    }

    const focusTimer = window.setTimeout(() => {
      const dialog = dialogRef.current;
      if (!dialog) return;
      const focusable = getFocusableElements(dialog);
      const preferred = focusable.find(
        (element) => element.getAttribute('data-modal-initial-focus') === 'true'
      );
      const target = preferred ?? focusable[0] ?? dialog;
      target.focus();
    }, 0);

    return () => {
      window.clearTimeout(focusTimer);
      document.body.style.overflow = previousOverflow;
      if (releasedGutter > 0) root.style.marginRight = previousMarginRight;
      if (opener?.isConnected) {
        opener.focus();
      }
    };
  }, [enabled]);

  useEffect(() => {
    if (!enabled) return;
    const dialog = dialogRef.current;
    if (!dialog || !closeDisabled) return;
    const focusable = getFocusableElements(dialog);
    const active = document.activeElement;
    const activeIndex = focusable.findIndex((element) => element === active);
    const targetIndex = resolveModalFocusRecoveryTarget({
      activeIndex,
      closeDisabled,
      focusableCount: focusable.length,
    });
    if (targetIndex === null) return;
    if (targetIndex === -1) {
      dialog.focus();
      return;
    }
    focusable[targetIndex]?.focus();
  }, [closeDisabled, enabled]);

  const onDialogKeyDown = useCallback(
    (event: ReactKeyboardEvent<T>) => {
      if (event.key === 'Escape') {
        if (!closeDisabled) {
          event.preventDefault();
          onCloseRef.current();
        }
        return;
      }
      if (event.key !== 'Tab') return;

      const dialog = dialogRef.current;
      if (!dialog) return;
      const focusable = getFocusableElements(dialog);
      const active = document.activeElement;
      const activeIndex = focusable.findIndex((element) => element === active);
      const targetIndex = resolveModalTabTarget({
        activeIndex,
        focusableCount: focusable.length,
        shiftKey: event.shiftKey,
        activeInside: dialog.contains(active),
      });
      if (targetIndex === null) return;
      event.preventDefault();
      if (targetIndex === -1) {
        dialog.focus();
        return;
      }
      focusable[targetIndex]?.focus();
    },
    [closeDisabled]
  );

  return { dialogRef, onDialogKeyDown };
}
