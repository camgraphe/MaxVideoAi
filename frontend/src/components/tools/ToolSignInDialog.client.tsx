'use client';
import { useId } from 'react';
import { Button, ButtonLink } from '@/components/ui/Button';
import { useAccessibleModal } from '@/components/ui/useAccessibleModal';

type Props = {
  copy: { title: string; body: string; primary: string; secondary: string; close: string };
  onClose: () => void;
  signUp: string;
  signIn: string;
};

export function ToolSignInDialog({ copy, onClose, signUp, signIn }: Props) {
  const title = useId();
  const description = useId();
  const { dialogRef, onDialogKeyDown } = useAccessibleModal({ onClose });
  return (
    <div className="fixed inset-0 z-[10050] flex items-center justify-center bg-surface-on-media-dark-60 px-3 py-6 sm:px-6">
      <div className="absolute inset-0" role="presentation" onClick={onClose} />
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby={title} aria-describedby={description}
        onKeyDown={onDialogKeyDown} tabIndex={-1}
        className="relative z-10 max-h-full w-full max-w-md overflow-y-auto rounded-modal border border-border bg-surface p-6 shadow-float">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id={title} className="text-base font-semibold text-text-primary">{copy.title}</h2>
            <p id={description} className="mt-2 text-sm text-text-secondary">{copy.body}</p>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={onClose} data-modal-initial-focus="true">
            {copy.close}
          </Button>
        </div>
        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-end">
          <ButtonLink href={signUp} size="sm">{copy.primary}</ButtonLink>
          <ButtonLink href={signIn} variant="outline" size="sm">{copy.secondary}</ButtonLink>
        </div>
      </div>
    </div>
  );
}
