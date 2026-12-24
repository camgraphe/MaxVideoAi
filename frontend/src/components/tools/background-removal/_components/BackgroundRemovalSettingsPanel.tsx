import { CutoutPalette } from './CutoutPalette';
import { CutoutRun, CutoutSaved } from './CutoutRun';
import styles from './cutout.module.css';
import { BACKGROUND_REMOVAL_OUTPUT_CODECS, formatBackgroundRemovalOutputCodecLabel } from '@/lib/tools-background-removal';
import { useI18n } from '@/lib/i18n/I18nProvider';
import { toolboxCopy } from '../../toolbox-copy';
import type { BackgroundRemovalOutputCodec, BackgroundRemovalStudioBackgroundColor } from '@/types/tools-background-removal';
import type { BackgroundRemovalWorkspaceCopy } from '../_lib/background-removal-workspace-copy';
export function BackgroundRemovalSettingsPanel(props: {
  backgroundColor: BackgroundRemovalStudioBackgroundColor;
  isAuthenticated: boolean;
  canRun: boolean;
  saved: boolean;
  hasAudio?: boolean;
  copy: BackgroundRemovalWorkspaceCopy;
  error: string | null;
  message: string | null;
  onBackgroundColorChange: (value: BackgroundRemovalStudioBackgroundColor) => void;
  onOutputCodecChange: (value: BackgroundRemovalOutputCodec) => void;
  onPreserveAudioChange: (value: boolean) => void;
  onRun: () => void;
  outputCodec: BackgroundRemovalOutputCodec;
  preserveAudio: boolean;
  quoteError?: string | null;
  onRefreshQuote: () => void;
  priceHint: string;
  priceLoading?: boolean;
  priceLabel: string;
  running: boolean;
}) {
  const { locale } = useI18n();
  const copy = toolboxCopy(locale);
  const localize = (en: string, fr: string, es: string) => locale === 'fr' ? fr : locale === 'es' ? es : en;
  const transparent = props.backgroundColor === 'Transparent';
  const gif = props.outputCodec === 'gif';
  const silent = gif || props.hasAudio === false;
  function selectColor(color: BackgroundRemovalStudioBackgroundColor) {
    if (color === 'Transparent') props.onOutputCodecChange('webm_vp9');
    else if (transparent) props.onOutputCodecChange('mp4_h264');
    props.onBackgroundColorChange(color);
  }

  // Keep the two WebM finishes explicit. The virtual choice never leaves this control.
  const solidWebm = 'webm_vp9_solid';
  const selectedExport = props.outputCodec === 'webm_vp9' && !transparent ? solidWebm : props.outputCodec;
  const alphaLabel = localize('Transparent', 'Transparent', 'Transparente');
  const solidLabel = localize('Solid color', 'Fond uni', 'Color sólido');
  function selectExport(value: string) {
    const codec = BACKGROUND_REMOVAL_OUTPUT_CODECS.find(item => item === value);
    if (!codec && value !== solidWebm) return;
    if (value === 'webm_vp9') props.onBackgroundColorChange('Transparent');
    else if (transparent) props.onBackgroundColorChange('Green');
    props.onOutputCodecChange(codec ?? 'webm_vp9');
  }

  const hint = localize('Only WebM VP9 can keep the background transparent.', 'Seul WebM VP9 conserve la transparence.', 'Solo WebM VP9 conserva la transparencia.');
  const detail = transparent
    ? props.isAuthenticated
      ? localize('Players that ignore alpha may show the original background.', 'Un lecteur qui ignore le canal alpha peut afficher le fond d’origine.', 'Un reproductor que ignore el canal alfa puede mostrar el fondo original.')
      : localize('Other formats start with a green background.', 'Les autres formats passent sur fond vert par défaut.', 'Los otros formatos usan verde por defecto.')
    : gif ? localize('GIF has no audio.', 'Le GIF est muet.', 'El GIF no tiene sonido.')
    : localize('The selected color stays in the video.', 'La couleur choisie reste dans la vidéo.', 'El color elegido queda en el video.');
  return <fieldset disabled={props.running} className="order-3 min-w-0 w-full">
    <legend className="sr-only">{copy.settings}</legend>
    <CutoutPalette locale={locale} color={props.backgroundColor} onChange={selectColor} />
    <div className={styles.format}>
      <label className="grid gap-2">
        <span className={styles.label}>
          {localize('Export', 'Export', 'Exportación')}
          <strong>{transparent ? alphaLabel : solidLabel}</strong>
        </span>
        <select aria-label={copy.format} aria-describedby="cutout-export-note" value={selectedExport}
          onChange={event => selectExport(event.target.value)}>
          {BACKGROUND_REMOVAL_OUTPUT_CODECS.map(codec => <option key={codec} value={codec}>
            {formatBackgroundRemovalOutputCodecLabel(codec, true)} · {codec === 'webm_vp9' ? alphaLabel : solidLabel}
          </option>)}
          <option value={solidWebm}>WebM VP9 · {solidLabel}</option>
        </select>
      </label>
      <p className={styles.note} role="status" id="cutout-export-note">{hint} {detail}</p>
    </div>
    <label className={styles.sound}>
      <input type="checkbox" disabled={silent} checked={!silent && props.preserveAudio}
        onChange={event => props.onPreserveAudioChange(event.target.checked)} />
      {props.hasAudio === false && !gif
        ? localize('No audio in this clip', 'Cette vidéo est muette', 'Este video no tiene sonido')
        : copy.keepAudio}
    </label>
    {props.saved && <CutoutSaved label={props.copy.saved} />}
    {props.isAuthenticated && !props.saved && <CutoutRun locale={locale} ready={props.canRun} running={props.running}
      loading={props.priceLoading} price={props.priceLabel} error={props.quoteError ? props.priceHint : null}
      onRetry={props.onRefreshQuote} onRun={props.onRun} />}
    {props.error ? <p role="alert" className="mt-3 text-xs text-danger">{props.error}</p> : null}
    {props.message ? <p role="status" className="mt-3 text-xs text-text-secondary">{props.message}</p> : null}
  </fieldset>;
}
