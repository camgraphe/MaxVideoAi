import { useEffect, useRef, useState } from 'react';
import { useLibraryMediaAccess } from '@/hooks/useLibraryMediaAccess';
import { invalidateLibraryMedia } from '@/hooks/useLibraryCacheRevision';
import { LIVE_PRICING_POLICY_REVISION, PRICING_POLICY_HEADER } from '@/lib/membership-policy';
import { ownedAuthFetch } from '@/lib/owned-auth-fetch';
import type { BackgroundImageResponse as Result, BackgroundRemovalStudioBackgroundColor as Color } from '@/types/tools-background-removal';
import { selectCreatorSource, type CreatorSource } from '../../creator/creator-source-selection';
import { useToolQuote } from '../../useToolQuote';

type Params = { userId?: string; active: boolean; initial?: Color; locale: string; onSuccess: () => void };

export function useBackgroundImage({ userId, active, initial, locale, onSuccess }: Params) {
  const localize = (en: string, fr: string, es: string) => locale === 'fr' ? fr : locale === 'es' ? es : en;
  const [color, setColor] = useState<Color>(initial ?? 'Transparent');
  const [source, setSource] = useState<CreatorSource | null>(null);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<'upload' | 'run' | null>(null);
  const current = useRef<AbortController | null>(null);
  const busy = pending !== null;
  useEffect(() => () => { current.current?.abort(); current.current = null; }, [userId]);
  const access = useLibraryMediaAccess({ userId, asset: source ?? {} });
  const url = access.retired ? undefined : access.access.accessUrl ??
    (source?.readAccessRef || source?.readAccessOwnerId ? undefined : source?.url);
  const refreshAccess = access.refresh;
  useEffect(() => {
    if (active && source && !url && !access.retired) void refreshAccess();
  }, [access.retired, active, refreshAccess, source, url]);
  const request = active && source && !access.retired ? {
    toolId: 'background-removal', mediaType: 'image', inputs: [source.ref], backgroundColor: color, outputFormat: 'png',
  } : null;
  const quote = useToolQuote(result || pending === 'upload' ? null : request, userId);
  const ready = Boolean(userId && url && request && quote.ready && quote.quote?.quoteId && quote.quote.inputKey && !busy);
  const price = quote.quote && new Intl.NumberFormat(locale, { style: 'currency', currency: quote.quote.currency }).format(quote.quote.totalCents / 100);
  const badSource = localize('Choose a JPG, PNG or WebP photo.', 'Choisissez une photo JPG, PNG ou WebP.', 'Elige una foto JPG, PNG o WebP.');

  function choose(asset: unknown, name?: string) {
    try {
      setSource(selectCreatorSource(asset, 'image', name));
      setError(null);
    } catch {
      setSource(null);
      setError(badSource);
    }
    setResult(null);
    setLibraryOpen(false);
  }

  async function upload(file?: File) {
    if (!userId || !file || current.current) return;
    // Replacing a file must retire the previous quote even if the new import fails.
    setSource(null);
    setResult(null);
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) { setError(badSource); return; }
    const controller = new AbortController();
    current.current = controller;
    setPending('upload');
    setError(null);
    try {
      const body = new FormData();
      body.append('file', file, file.name);
      const response = await ownedAuthFetch('/api/uploads/image', userId, { method: 'POST', body, signal: controller.signal });
      const data = await response.json();
      if (!response.ok || !data?.ok) throw new Error('upload');
      if (controller.signal.aborted) return;
      invalidateLibraryMedia(userId);
      choose(data.asset, file.name);
    } catch {
      if (!controller.signal.aborted) setError(localize(
        'Could not import this photo. Try again.', 'Import de la photo impossible. Réessayez.', 'No se pudo importar la foto. Vuelve a intentarlo.',
      ));
    } finally {
      if (current.current === controller) { current.current = null; setPending(null); }
    }
  }

  async function run() {
    if (!ready || !request || !userId || !quote.quote || current.current) return;
    const controller = new AbortController();
    current.current = controller;
    setPending('run');
    setError(null);
    const event = (name: string, jobId?: string) => window.dispatchEvent(new CustomEvent(name, {
      detail: { tool: 'background-removal', mediaType: 'image', jobId },
    }));
    event('tool_start');
    try {
      const response = await ownedAuthFetch('/api/tools/background-removal', userId, {
        method: 'POST', signal: controller.signal,
        headers: { 'Content-Type': 'application/json', [PRICING_POLICY_HEADER]: LIVE_PRICING_POLICY_REVISION },
        body: JSON.stringify({ ...request, acceptedQuote: quote.quote }),
      });
      const data = await response.json();
      if (controller.signal.aborted) return;
      if (!response.ok || !data?.ok || !data.output?.url) {
        throw new Error(data?.error?.code ?? 'failed');
      }
      setResult(data);
      event('tool_success', data.jobId);
      invalidateLibraryMedia(userId);
      onSuccess();
    } catch (reason) {
      if (controller.signal.aborted) return;
      const code = reason instanceof Error ? reason.message : '';
      event('tool_error');
      quote.refresh();
      setError(code === 'quote_changed'
        ? localize('Review the updated price before confirming.', 'Vérifiez le nouveau prix avant de confirmer.', 'Revisa el nuevo precio antes de confirmar.')
        : code === 'insufficient_wallet_funds'
          ? localize('Add funds to your wallet to continue.', 'Rechargez le portefeuille pour continuer.', 'Recarga tu saldo para continuar.')
          : localize('Check your library before retrying.', 'Vérifiez votre bibliothèque avant de réessayer.', 'Consulta tu biblioteca antes de reintentar.'));
    } finally {
      if (current.current === controller) { current.current = null; setPending(null); }
    }
  }
  return {
    color, setColor: (value: Color) => {
      if (value !== color) { setColor(value); setError(null); setResult(null); }
    },
    source, choose, upload, run, pending, busy, ready, result, price, error: access.retired ? badSource : error,
    libraryOpen, setLibraryOpen, quote, url, refreshAccess: access.refresh,
  };
}
