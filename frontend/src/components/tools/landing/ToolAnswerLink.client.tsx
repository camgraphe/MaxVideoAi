'use client';
import React, { useEffect, useRef, useState } from 'react';
import { Check, Link2 } from 'lucide-react';
import { copyTextToClipboard } from '@/lib/clipboard';

type Props = { href: string; url: string; label: string; copied: string; manual: string };

/** The native anchor works without hydration. Copy only the localized canonical
 * URL and fragment, even when the visitor arrived with tracking parameters. */
export function ToolAnswerLink({ href, url, label, copied, manual }: Props) {
  const [result, setResult] = useState<'copied' | 'manual' | null>(null);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (result === 'manual') {
      input.current?.focus({ preventScroll: true });
      input.current?.select();
    } else if (result === 'copied') {
      const timer = window.setTimeout(() => setResult(null), 3000);
      return () => window.clearTimeout(timer);
    }
  }, [result]);
  return <>
    <a className="tool-answer-link" href={href} data-answer-url={url} onClick={async event => {
      if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey || event.button !== 0) return;
      event.preventDefault();
      const ok = await copyTextToClipboard(url).catch(() => false);
      setResult(ok ? 'copied' : 'manual');
    }}>
      {result === 'copied' ? <Check size={16} aria-hidden/> : <Link2 size={16} aria-hidden/>}
      <span aria-live="polite">{result === 'copied' ? copied : label}</span>
    </a>
    {result === 'manual' && <input ref={input} readOnly aria-label={manual} value={url}
      onFocus={event => event.currentTarget.select()} onBlur={() => setResult(null)} />}
  </>;
}
