'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/Button';
import type { AssetBrowserAsset } from '@/components/library/AssetLibraryBrowser';
import { ownedAuthFetch } from '@/lib/owned-auth-fetch';
import { importLibraryFile, LibraryImportCompletionError } from '@/lib/library-file-import';
import { stageMediaHandoff } from '@/lib/media-handoff';

const labels = {
  en: ['Use the last frame in a new video', 'Save the final frame to your library and open it in Create.', 'Preparing…', 'Could not open this frame. Try again.'],
  fr: ['Utiliser la dernière image dans une vidéo', 'Enregistrez la dernière image dans votre bibliothèque et ouvrez-la dans Créer.', 'Préparation…', 'Impossible d’ouvrir cette image. Réessayez.'],
  es: ['Usar el último fotograma en un vídeo', 'Guarda el último fotograma en tu biblioteca y ábrelo en Crear.', 'Preparando…', 'No se pudo abrir este fotograma. Inténtalo de nuevo.'],
};

export function LastFrameHandoff({jobId, userId, locale}: {jobId: string; userId: string; locale: string}) {
  const url = '/api/jobs/' + encodeURIComponent(jobId) + '/last-frame';
  const copy = labels[locale === 'fr' || locale === 'es' ? locale : 'en'];
  const router = useRouter();
  const controller = useRef<AbortController | null>(null);
  const saved = useRef<AssetBrowserAsset | null>(null);
  const incomplete = useRef<LibraryImportCompletionError | null>(null);
  const busy = useRef(false);
  const [available, setAvailable] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    const operation = new AbortController();
    controller.current = operation;
    // HEAD discovers a video source. Opening a library page never extracts or uploads anything.
    void ownedAuthFetch(url, userId, {method: 'HEAD', signal: operation.signal}).then(response => {
      if (!operation.signal.aborted) setAvailable(response.ok);
    }).catch(() => {});
    return () => operation.abort();
  }, [url, userId]);

  async function attach() {
    const signal = controller.current?.signal;
    if (!signal || signal.aborted || busy.current) return;
    busy.current = true;
    setPending(true);
    setError(false);
    try {
      if (incomplete.current) {
        saved.current = await incomplete.current.finish(signal);
        incomplete.current = null;
      }
      if (!saved.current) {
        const response = await ownedAuthFetch(url, userId, {signal});
        if (!response.ok || response.headers.get('content-type') !== 'image/jpeg') throw Error('FRAME_UNAVAILABLE');
        const file = new File([await response.blob()], 'last-frame.jpg', {type: 'image/jpeg'});
        saved.current = await importLibraryFile(file, {userId, signal});
      }
      signal.throwIfAborted();
      router.push(stageMediaHandoff(window.sessionStorage, userId, saved.current, 'video', crypto.randomUUID()));
    } catch (reason) {
      if (reason instanceof LibraryImportCompletionError) incomplete.current = reason;
      if (!signal.aborted) setError(true);
    } finally {
      busy.current = false;
      if (!signal.aborted) setPending(false);
    }
  }

  if (!available) return null;
  return <div className="space-y-2 text-sm">
    <p>{copy[1]}</p>
    <Button type="button" disabled={pending} onClick={() => void attach()}>{pending ? copy[2] : copy[0]}</Button>
    {error ? <p role="alert">{copy[3]}</p> : null}
  </div>;
}
