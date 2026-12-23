import { backgroundColorLabels, backgroundSwatch } from '../_lib/background-swatches';
import { BACKGROUND_REMOVAL_OUTPUT_CODECS, BACKGROUND_REMOVAL_STUDIO_COLORS, formatBackgroundRemovalOutputCodecLabel } from '@/lib/tools-background-removal';
import { useI18n } from '@/lib/i18n/I18nProvider';
import { toolboxCopy } from '../../toolbox-copy';
import type { BackgroundRemovalOutputCodec, BackgroundRemovalStudioBackgroundColor } from '@/types/tools-background-removal';
import type { BackgroundRemovalWorkspaceCopy } from '../_lib/background-removal-workspace-copy';
export function BackgroundRemovalSettingsPanel(props: {
  backgroundColor: BackgroundRemovalStudioBackgroundColor;
  isAuthenticated: boolean;
  canRun: boolean;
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
  const labels = backgroundColorLabels(locale);
  const transparent = props.backgroundColor === 'Transparent';
  const silent = props.outputCodec === 'gif';
  function selectColor(color: BackgroundRemovalStudioBackgroundColor) {
    if (color === 'Transparent') props.onOutputCodecChange('webm_vp9');
    else if (transparent) props.onOutputCodecChange('mp4_h264');
    props.onBackgroundColorChange(color);
  }
  function selectCodec(codec: BackgroundRemovalOutputCodec) {
    if (codec === 'gif') props.onPreserveAudioChange(false);
    props.onOutputCodecChange(codec);
  }
  return <fieldset disabled={props.running} className="order-3 min-w-0 w-full">
    <legend className="sr-only">{copy.settings}</legend>
    <div className="flex items-center justify-between gap-2 text-xs">
      <span>{copy.background}</span>
      <span aria-live="polite" className="font-semibold">{labels[props.backgroundColor]}</span>
    </div>
    <div className="mt-2 grid grid-cols-6" role="group" aria-label={copy.background}>
      {BACKGROUND_REMOVAL_STUDIO_COLORS.map(color => (
        <button type="button" className="grid min-h-11 place-items-center rounded-lg"
          key={color} aria-pressed={props.backgroundColor === color} aria-label={labels[color]}
          title={labels[color]} onClick={() => selectColor(color)}>
          <span aria-hidden className={`block h-6 w-6 rounded-full border border-black/15 ${props.backgroundColor === color ? 'ring-2 ring-brand ring-offset-2 ring-offset-surface' : ''}`}
            style={{ background: backgroundSwatch(color, 10) }} />
        </button>
      ))}
    </div>
    <p className="mt-2 text-xs leading-5 text-text-secondary" role="status">
      {transparent
        ? localize('WebM VP9 keeps transparency. Choose a color for MP4 or MOV.', 'WebM VP9 conserve la transparence. Choisissez une couleur pour un MP4 ou un MOV.', 'WebM VP9 conserva la transparencia. Elige un color para MP4 o MOV.')
        : silent ? localize('GIF has no audio.', 'Le GIF est muet.', 'El GIF no tiene sonido.')
        : localize('Solid color', 'Fond uni', 'Color sólido') + ' · ' + formatBackgroundRemovalOutputCodecLabel(props.outputCodec, true)}
    </p>
    <details className="my-3">
      <summary className="flex min-h-11 cursor-pointer items-center text-xs text-text-secondary">+ {copy.advanced}</summary>
      {!transparent && <label className="grid gap-2 text-xs">{copy.format}
        <select className="w-full rounded-lg border border-border bg-surface px-3" value={props.outputCodec}
          onChange={event => selectCodec(event.target.value as BackgroundRemovalOutputCodec)}>
          {BACKGROUND_REMOVAL_OUTPUT_CODECS.map(codec => <option key={codec} value={codec}>
            {formatBackgroundRemovalOutputCodecLabel(codec, true)}
          </option>)}
        </select>
      </label>}
      <label className="my-2 flex min-h-11 items-center gap-3 text-xs">
        <input type="checkbox" className="h-4 w-4 accent-[var(--brand)]" disabled={silent} checked={!silent && props.preserveAudio}
          onChange={event => props.onPreserveAudioChange(event.target.checked)} />
        {copy.keepAudio}
      </label>
    </details>
    {props.isAuthenticated && <button type="button" onClick={props.onRun} disabled={!props.canRun}
      className="min-h-12 w-full rounded-xl bg-brand px-4 text-sm font-semibold text-on-brand">
      {props.running ? copy.processing : props.priceLoading ? copy.priceLoading : copy.removeBackground}
      {!props.running && !props.priceLoading && props.priceLabel !== '—' ? ` · ${props.priceLabel}` : ''}
    </button>}
    {props.quoteError ? <button type="button" className="min-h-11 text-xs underline" onClick={props.onRefreshQuote}>{copy.retryPrice}</button> : null}
    {props.error ? <p role="alert" className="mt-3 text-xs text-danger">{props.error}</p> : null}
    {props.message ? <p role="status" className="mt-3 text-xs text-text-secondary">{props.message}</p> : null}
  </fieldset>;
}
