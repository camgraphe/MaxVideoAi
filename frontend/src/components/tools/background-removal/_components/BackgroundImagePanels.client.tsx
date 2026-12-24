'use client';

/* eslint-disable @next/next/no-img-element */
import dynamic from 'next/dynamic';
import { Download } from 'lucide-react';
import { MediaDestinationActions } from '@/components/library/MediaDestinationActions.client';
import { triggerAppDownload } from '@/lib/download';
import { ToolEmptyPreview, ToolProcessing, ToolSourceInput } from '../../ToolWorkbench';
import { ToolImageComparison } from '../../ToolImageComparison.client';
import { toolboxCopy } from '../../toolbox-copy';
import type { useBackgroundImage } from '../_hooks/useBackgroundImage';
import { backgroundSwatch } from '../_lib/background-swatches';
import { CutoutPalette } from './CutoutPalette';
import { CutoutRun, CutoutSaved } from './CutoutRun';
import { CutoutExample } from './CutoutExample.client';
import styles from './cutout.module.css';

const Library = dynamic(() => import('../../creator/CreatorSourcePicker.client').then(module => module.CreatorLibraryPicker));
type Props = { photo: ReturnType<typeof useBackgroundImage>; userId?: string; locale: string };

export function PhotoSource({ photo, userId, locale }: Props) {
  return <>
    <ToolSourceInput compact locale={locale} kind="image" url="" allowUrl={false} onUrlChange={() => {}} name={photo.source?.name}
      accept="image/png,image/jpeg,image/webp" disabled={!userId || photo.busy} uploading={photo.pending === 'upload'}
      onUpload={event => { void photo.upload(event.target.files?.[0]); event.currentTarget.value = ''; }}
      onLibrary={() => photo.setLibraryOpen(true)} />
    {photo.libraryOpen && userId && <Library open intent="background-removal:image" kind="image"
      userId={userId} locale={locale} disabled={photo.busy} onClose={() => photo.setLibraryOpen(false)}
      onSelect={asset => photo.choose(asset, toolboxCopy(locale).library)} />}
  </>;
}

export function PhotoSettings({ photo, userId, locale, savedLabel }: Props & { savedLabel: string }) {
  const localize = (en: string, fr: string, es: string) => locale === 'fr' ? fr : locale === 'es' ? es : en;
  const copy = toolboxCopy(locale);
  const transparent = photo.color === 'Transparent';
  return <fieldset disabled={photo.busy} className="order-3 min-w-0 w-full">
    <legend className="sr-only">{copy.settings}</legend>
    <CutoutPalette locale={locale} color={photo.color} onChange={photo.setColor} />
    <div className={styles.format}>
      <div className={styles.label}><span>{localize('Export', 'Export', 'Exportación')}</span><strong>PNG</strong></div>
      <p className={styles.note}>{transparent
        ? localize('Transparent PNG at the original size.', 'PNG transparent aux dimensions d’origine.', 'PNG transparente al tamaño original.')
        : localize('Full-size PNG with the selected background.', 'PNG aux dimensions d’origine avec le fond choisi.', 'PNG al tamaño original con el fondo elegido.')}</p>
    </div>
    {userId && !photo.result && <CutoutRun locale={locale} ready={photo.ready} running={photo.pending === 'run'}
      price={photo.price ?? undefined} loading={photo.quote.loading}
      error={photo.quote.error && localize('Price unavailable. Check the photo.', 'Prix indisponible. Vérifiez la photo.', 'Precio no disponible. Revisa la foto.')}
      onRetry={photo.quote.refresh} onRun={() => void photo.run()} />}
    {photo.result && <CutoutSaved label={savedLabel} />}
    {photo.error && <p role="alert" className="mt-3 text-xs text-danger">{photo.error}</p>}
  </fieldset>;
}

export function PhotoPreview({ photo, userId, locale }: Props) {
  const copy = toolboxCopy(locale);
  const localize = (en: string, fr: string, es: string) => locale === 'fr' ? fr : locale === 'es' ? es : en;
  const output = photo.result?.output;
  const original = <img src={photo.url} className={styles.photo} alt={copy.original} onError={() => void photo.refreshAccess()} />;
  if (!photo.source) return <ToolEmptyPreview locale={locale} visual="background-removal" photo>
    <CutoutExample key="photo" locale={locale} color={photo.color} photo />
  </ToolEmptyPreview>;
  return <div>
    {photo.pending === 'run' && <ToolProcessing locale={locale} />}
    {output && <div className={styles.photoActions}>
      <span>{output.width} × {output.height} · PNG</span>
      <button type="button" onClick={() => triggerAppDownload(output.url, 'cutout.png')}>
        <Download size={17} aria-hidden />{localize('Download PNG', 'Télécharger le PNG', 'Descargar PNG')}
      </button>
    </div>}
    {output && photo.url ? <ToolImageComparison className={styles.photoStage} background={backgroundSwatch('Transparent', 24)}
      label={localize('Compare the photo', 'Comparer la photo', 'Comparar la foto')}
      valueText={localize('{percent}% original photo', '{percent} % de la photo d’origine', '{percent} % de la foto original')}
      before={original} after={<img src={output.url} className={styles.photo} alt={copy.result} />} />
      : <div className={styles.photoStage}>{photo.url ? original : output ? <img src={output.url} className={styles.photo} alt={copy.result} /> : null}</div>}
    {output && <MediaDestinationActions userId={userId} locale={locale} asset={{
      id: output.assetId ?? output.outputId, url: output.url, kind: 'image', sourceOutputId: output.outputId,
      jobId: photo.result?.jobId, thumbUrl: output.thumbUrl, mime: 'image/png',
    }} />}
  </div>;
}
