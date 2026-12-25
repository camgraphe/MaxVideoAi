import { useEffect, useState } from 'react';

// Silent 32 × 32 VP9 sample. The left half is transparent, the right half opaque.
// canPlayType('video/webm') alone also succeeds on players that ignore the alpha plane.
const SAMPLE = '/assets/tools/cutout/alpha-e4cc3b12dd6e.webm';
let detection: Promise<boolean> | undefined;

function detectAlpha() {
  return new Promise<boolean>((resolve) => {
    const video = document.createElement('video');
    const timeout = window.setTimeout(() => finish(false), 5000);
    function finish(supported: boolean) {
      window.clearTimeout(timeout);
      video.onloadeddata = null;
      video.onerror = null;
      video.removeAttribute('src');
      video.load();
      resolve(supported);
    }
    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';
    video.onerror = () => finish(false);
    video.onloadeddata = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 32;
        const context = canvas.getContext('2d');
        if (!context) return finish(false);
        context.drawImage(video, 0, 0);
        const pixels = context.getImageData(0, 16, 32, 1).data;
        finish(pixels[6 * 4 + 3] < 8 && pixels[25 * 4 + 3] > 247);
      } catch {
        finish(false);
      }
    };
    video.src = SAMPLE;
    video.load();
  });
}

export function useVp9AlphaPreview(active: boolean, locale: string) {
  const [supported, setSupported] = useState<boolean | null>(null);
  useEffect(() => {
    if (!active || supported !== null) return;
    let current = true;
    detection ??= detectAlpha().catch(() => false);
    void detection.then(value => { if (current) setSupported(value); });
    return () => { current = false; };
  }, [active, supported]);
  if (!active || supported) return undefined;
  if (supported === null) return { notice: '' };
  return { notice: locale === 'fr'
    ? 'Aperçu fixe dans ce navigateur. Téléchargez le WebM pour le lire dans un logiciel compatible avec la transparence VP9.'
    : locale === 'es'
      ? 'Vista fija en este navegador. Descarga el WebM para reproducirlo en un editor compatible con la transparencia VP9.'
      : 'Still preview in this browser. Download the WebM to play it in an editor that supports VP9 transparency.' };
}
