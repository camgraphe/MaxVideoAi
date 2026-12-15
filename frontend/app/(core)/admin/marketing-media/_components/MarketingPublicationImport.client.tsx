'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { authFetch } from '@/lib/authFetch';
import { MAX_MARKETING_IMPORT_BODY_BYTES, type MarketingImportPreview } from '@/lib/marketing-media';

const endpoint = '/api/admin/marketing-media/import';
const sizeError = 'Choisissez un manifeste JSON dans la limite de 2 Mio.';

async function send(path: string, body: string, signal?: AbortSignal) {
  if (new TextEncoder().encode(body).byteLength > MAX_MARKETING_IMPORT_BODY_BYTES) throw new Error(sizeError);
  const response = await authFetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body,
    signal,
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload?.ok) throw new Error(payload?.error ?? 'Opération impossible. Réessayez.');
  return payload;
}

export function MarketingPublicationImport({
  disabled, onBusyChange, onSettled,
}: {
  disabled: boolean;
  onBusyChange: (busy: boolean) => void;
  onSettled: (imported: boolean) => Promise<void>;
}) {
  const fileInput = useRef<HTMLInputElement>(null);
  const previewRequest = useRef<AbortController | null>(null);
  const importingNow = useRef(false);
  const [previewing, setPreviewing] = useState(false);
  const [importing, setImporting] = useState(false);
  const [selection, setSelection] = useState<{ manifest: unknown; preview: MarketingImportPreview } | null>(null);
  const [permission, setPermission] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  useEffect(() => () => previewRequest.current?.abort(), []);

  async function previewFile(file: File | undefined) {
    if (importingNow.current) return;
    previewRequest.current?.abort();
    setSelection(null);
    setPermission(false);
    setError(null);
    setNotice(null);
    if (!file || file.size > MAX_MARKETING_IMPORT_BODY_BYTES) {
      setPreviewing(false);
      if (file) setError(sizeError);
      return;
    }
    const controller = new AbortController();
    previewRequest.current = controller;
    setPreviewing(true);
    try {
      const manifest: unknown = await file.text().then(text => {
        try { return JSON.parse(text); } catch { throw new Error('Choisissez un manifeste de publication au format JSON valide.'); }
      });
      if (controller.signal.aborted) return;
      const { preview } = await send(endpoint + '?preview=1', JSON.stringify({ manifest, permissionConfirmed: false }), controller.signal);
      if (!controller.signal.aborted) setSelection({ manifest, preview });
    } catch (err) {
      if (!controller.signal.aborted) setError(err instanceof Error ? err.message : 'Aperçu de ce manifeste indisponible.');
    } finally {
      if (!controller.signal.aborted) setPreviewing(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled || importingNow.current || !selection || !permission) return;
    importingNow.current = true;
    setImporting(true);
    onBusyChange(true);
    setError(null);
    setNotice(null);
    let successNotice: string | null = null;
    try {
      const { item } = await send(endpoint, JSON.stringify({ manifest: selection.manifest, permissionConfirmed: true }));
      successNotice = item.visibility === 'public'
        ? 'Cette publication est déjà publique. Sa copie a été conservée.'
        : 'Copie privée enregistrée. Vérifiez-la dans la médiathèque avant de publier.';
      setSelection(null);
      setPermission(false);
      if (fileInput.current) fileInput.current.value = '';
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Importation impossible.');
    } finally {
      try {
        await onSettled(successNotice !== null);
        setNotice(successNotice);
      } finally {
        importingNow.current = false;
        setImporting(false);
        onBusyChange(false);
      }
    }
  }

  return (
    <form className="mt-3 grid gap-3" onSubmit={event => void submit(event)}>
      <p className="text-sm text-text-secondary">Choisissez une publication exportée ou le manifeste HappyWan vérifié. Réutilisez le même manifeste pour reprendre un import.</p>
      <label className="grid gap-1 text-sm font-medium">
        Manifeste de publication
        <input ref={fileInput} type="file" accept=".json,application/json" disabled={disabled || importing}
          className="w-full min-w-0 rounded-input border border-border bg-bg p-2"
          onChange={event => void previewFile(event.currentTarget.files?.[0])} />
      </label>
      {previewing ? <p role="status" className="text-sm text-text-secondary">Validation du manifeste…</p> : null}
      {selection ? (
        <dl className="grid grid-cols-2 gap-x-3 gap-y-2 py-2 text-sm sm:grid-cols-4">
          <div className="col-span-2 min-w-0"><dt>Publication</dt><dd className="break-words font-semibold">{selection.preview.name}</dd>
            <dd className="break-all text-xs text-text-muted">{selection.preview.videoId}</dd></div>
          <div><dt>Durée</dt><dd>{selection.preview.durationSec} secondes</dd></div>
          <div><dt>Résolution</dt><dd>{selection.preview.resolution ?? 'Non précisée'}</dd></div>
          <div><dt>Fichiers requis</dt><dd>{selection.preview.fileCount}</dd></div>
        </dl>
      ) : null}
      <label className="flex items-start gap-2 text-sm text-text-secondary">
        <input type="checkbox" className="mt-1" checked={permission} disabled={disabled || importing || !selection}
          onChange={event => setPermission(event.target.checked)} />
        J’ai l’autorisation de copier cette vidéo publique, son prompt et toutes ses références.
      </label>
      <div><Button type="submit" disabled={disabled || importing || !selection || !permission}>
        {importing ? 'Import en cours…' : 'Importer une copie privée'}
      </Button></div>
      {error ? <p role="alert" className="rounded-lg border border-error-border bg-error-bg p-3 text-sm text-error">{error}</p> : null}
      {notice ? <p role="status" className="text-sm text-text-secondary">{notice}</p> : null}
    </form>
  );
}
