import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLibraryMediaAccess } from '@/hooks/useLibraryMediaAccess';
import {
  fetchBackgroundRemovalLibraryAssets,
  readBackgroundRemovalVideoMetadata,
  uploadSourceVideo,
} from '../_lib/background-removal-workspace-helpers';
import type {
  BackgroundRemovalSourceAsset,
  BackgroundRemovalVideoMetadata,
} from '../_lib/background-removal-workspace-types';

type LibrarySource = 'all' | 'upload' | 'generated' | 'background-removal';

export function useBackgroundRemovalSourceMedia(params: {
  userId?: string;
  locale: string;
  onSourceChanged?: () => void;
  maxDurationSeconds: number;
}) {
  const lang = params.locale;
  const formatHint = lang === 'fr' ? 'Choisissez une vidéo MP4, MOV ou WebM.'
    : lang === 'es' ? 'Elige un video MP4, MOV o WebM.' : 'Choose an MP4, MOV or WebM video.';
  const libraryRequestRef = useRef(0);
  const uploadRequestRef = useRef<AbortController | null>(null);
  const uploadPreviewRef = useRef<string | null>(null);
  const [uploadPreviewUrl, setUploadPreviewUrl] = useState<string | null>(null);
  const releaseUploadPreview = useCallback(() => {
    if (uploadPreviewRef.current) URL.revokeObjectURL(uploadPreviewRef.current);
    uploadPreviewRef.current = null;
  }, []);

  useEffect(() => () => {
    libraryRequestRef.current += 1;
    uploadRequestRef.current?.abort();
    uploadRequestRef.current = null;
    releaseUploadPreview();
  }, [releaseUploadPreview]);
  const [loadedLibrarySource, setLoadedLibrarySource] = useState<LibrarySource | null>(null);
  const [videoUrl, setVideoUrl] = useState('');
  const [source, setSource] = useState<BackgroundRemovalSourceAsset | null>(null);
  const [metadata, setMetadata] = useState<BackgroundRemovalVideoMetadata | null>(null);
  const [metadataLoading, setMetadataLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [sourceError, setSourceError] = useState<string | null>(null);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [librarySource, setLibrarySource] = useState<LibrarySource>('all');
  const [libraryAssets, setLibraryAssets] = useState<BackgroundRemovalSourceAsset[]>([]);
  const [libraryLoading, setLibraryLoading] = useState(false);
  const [libraryError, setLibraryError] = useState<string | null>(null);

  const librarySourceOptions = useMemo(
    () =>
      [
        { value: 'all' as const, label: 'All videos' },
        { value: 'upload' as const, label: 'Uploaded' },
        { value: 'generated' as const, label: 'Generated' },
        { value: 'background-removal' as const, label: 'Background removal' },
      ],
    []
  );

  const applySource = useCallback(
    (asset: BackgroundRemovalSourceAsset | null, url: string) => {
      uploadRequestRef.current?.abort();
      uploadRequestRef.current = null;
      releaseUploadPreview();
      setUploadPreviewUrl(null);
      setUploading(false);
      setSource(asset);
      setVideoUrl(url);
      setMetadata(null);
      setSourceError(null);
      params.onSourceChanged?.();
    },
    [params, releaseUploadPreview]
  );

  const changeVideoUrl = useCallback(
    (url: string) => {
      applySource(null, url);
    },
    [applySource]
  );

  const handleUpload = useCallback(
    async (file: File | null | undefined) => {
      if (!file || !params.userId) return;
      if (!['video/mp4', 'video/quicktime', 'video/webm'].includes(file.type)) {
        setSourceError(formatHint);
        return;
      }
      uploadRequestRef.current?.abort();
      const controller = new AbortController();
      uploadRequestRef.current = controller;
      setUploading(true);
      setSourceError(null);
      releaseUploadPreview();
      try {
        uploadPreviewRef.current = URL.createObjectURL(file);
      } catch {
        // The uploaded asset can still be previewed if the local URL cannot be created.
      }
      setUploadPreviewUrl(uploadPreviewRef.current);
      try {
        const uploaded = await uploadSourceVideo(file, params.userId, controller.signal);
        if (controller.signal.aborted || uploadRequestRef.current !== controller) return;
        applySource(uploaded, uploaded.url);
      } catch (error) {
        if (controller.signal.aborted || uploadRequestRef.current !== controller) return;
        setSourceError(error instanceof Error ? error.message : 'Upload failed.');
      } finally {
        if (uploadRequestRef.current === controller) {
          uploadRequestRef.current = null;
          releaseUploadPreview();
          setUploadPreviewUrl(null);
          setUploading(false);
        }
      }
    },
    [applySource, params.userId, releaseUploadPreview, formatHint]
  );

  const refreshLibrary = useCallback(async () => {
    if (!params.userId) return;
    const requestId = ++libraryRequestRef.current;
    setLibraryLoading(true);
    setLibraryError(null);
    try {
      const assets = await fetchBackgroundRemovalLibraryAssets(librarySource, params.userId);
      if (requestId !== libraryRequestRef.current) return;
      setLibraryAssets(assets);
      setLoadedLibrarySource(librarySource);
    } catch (error) {
      if (requestId !== libraryRequestRef.current) return;
      setLibraryError(error instanceof Error ? error.message : 'Could not load library videos.');
    } finally {
      if (requestId === libraryRequestRef.current) setLibraryLoading(false);
    }
  }, [librarySource, params.userId]);

  useEffect(() => {
    if (!libraryOpen) return;
    void refreshLibrary();
  }, [libraryOpen, refreshLibrary]);

  const selectLibraryAsset = useCallback(
    (asset: BackgroundRemovalSourceAsset) => {
      applySource(asset, asset.url);
      setLibraryOpen(false);
    },
    [applySource]
  );

  const sourceAccess = useLibraryMediaAccess({ userId: params.userId, asset: source ?? {} });
  const { refresh: refreshSourceAccess } = sourceAccess;
  const needsReadAccess = Boolean(source?.readAccessRef || source?.readAccessOwnerId);
  const sourceReadUrl = sourceAccess.retired ? '' : sourceAccess.access.accessUrl ?? (needsReadAccess ? '' : videoUrl.trim());
  const sourceThumbnailUrl = sourceAccess.retired ? null :
    sourceAccess.access.thumbnailAccessUrl ?? (needsReadAccess ? null : source?.thumbUrl);

  useEffect(() => {
    if (needsReadAccess && !sourceAccess.retired && !sourceReadUrl) void refreshSourceAccess();
  }, [needsReadAccess, refreshSourceAccess, sourceAccess.retired, sourceReadUrl]);

  useEffect(() => {
    const url = sourceReadUrl;
    if (!url) {
      setMetadata(null);
      setMetadataLoading(false);
      return;
    }
    if (!/^https:\/\//i.test(url)) {
      setMetadata(null);
      setMetadataLoading(false);
      setSourceError(lang === 'fr' ? 'Collez une URL vidéo HTTPS.' : lang === 'es' ? 'Usa una URL de video HTTPS.' : 'Use an HTTPS video URL.');
      return;
    }

    let cancelled = false;
    setMetadata(null);
    setMetadataLoading(true);
    setSourceError(null);
    readBackgroundRemovalVideoMetadata(url)
      .then((nextMetadata) => {
        if (cancelled) return;
        setMetadata(nextMetadata);
        if (nextMetadata.durationSec > params.maxDurationSeconds) {
          const max = params.maxDurationSeconds;
          setSourceError(lang === 'fr' ? `Choisissez une vidéo de ${max} s maximum.` :
            lang === 'es' ? `Elige un video de hasta ${max} s.` : `Choose a video up to ${max} seconds.`);
        }
      })
      .catch(() => {
        if (!cancelled) setSourceError(lang === 'fr' ? 'Vidéo illisible. Essayez un fichier MP4, MOV ou WebM.'
          : lang === 'es' ? 'No se puede leer el video. Prueba con MP4, MOV o WebM.' : 'Video unavailable. Try an MP4, MOV or WebM file.');
      })
      .finally(() => {
        if (!cancelled) setMetadataLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [params.maxDurationSeconds, source, sourceReadUrl, videoUrl, lang]);

  return {
    changeVideoUrl,
    handleUpload,
    libraryAssets: loadedLibrarySource === librarySource ? libraryAssets : [],
    libraryError,
    libraryLoading,
    libraryOpen,
    librarySource,
    librarySourceOptions,
    metadata,
    metadataLoading,
    refreshLibrary,
    ensureSourceAccess: sourceAccess.ensureFresh,
    refreshSourceAccess,
    selectLibraryAsset,
    setLibraryOpen,
    setLibrarySource,
    source,
    sourceError,
    sourceReadUrl,
    sourceThumbnailUrl,
    uploadPreviewUrl,
    uploading,
    videoUrl,
  };
}
