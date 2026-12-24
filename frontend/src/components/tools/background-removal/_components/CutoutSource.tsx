import { LockKeyhole } from 'lucide-react';
import type { ReactNode } from 'react';
import { ToolAuthNotice } from '../../ToolWorkbench';
import { toolboxCopy } from '../../toolbox-copy';
import type { BackgroundRemovalStudioBackgroundColor } from '@/types/tools-background-removal';
import { CutoutModeSwitch, type CutoutKind } from './CutoutModeSwitch.client';
import styles from './cutout.module.css';

export function CutoutSource({ locale, kind, color, busy, onChange, signedIn, children, price, pricing, seconds, unavailable, done }: {
  locale: string;
  kind: CutoutKind;
  color: BackgroundRemovalStudioBackgroundColor;
  busy: boolean;
  onChange: (kind: CutoutKind) => void;
  signedIn: boolean;
  price?: string | null;
  pricing?: boolean;
  seconds?: number;
  unavailable?: boolean;
  done?: boolean;
  children: ReactNode;
}) {
  const input = kind === 'video' ? 'MP4, MOV, WebM · 60 s max' : 'JPG, PNG, WebP';
  const localize = (en: string, fr: string, es: string) => locale === 'fr' ? fr : locale === 'es' ? es : en;
  const guidance = localize('See the price on import. Pay only when you confirm.', 'Prix affiché à l’import. Paiement à la confirmation.', 'Verás el precio al importar. Solo pagas al confirmar.');
  const total = localize('Total', 'Total', 'Total');
  const basis = kind === 'image' ? localize('1 image', '1 photo', '1 foto')
    : seconds ? `${seconds} ` + localize('s billed', 's facturées', 's facturados') : '';
  return (
    <div className={styles.source}>
      <CutoutModeSwitch locale={locale} kind={kind} disabled={busy} onChange={onChange} />
      <p className={styles.sourceHint}>
        {!signedIn && <LockKeyhole size={13} aria-hidden />}
        {input}
      </p>
      {children}
      {!signedIn && <ToolAuthNotice locale={locale} path={`/app/tools/background-removal?kind=${kind}&background=${color}`} />}
      {!done && <div className={styles.priceLine} role="status" aria-atomic="true" data-cutout-price>
        {pricing ? toolboxCopy(locale).priceLoading
          : unavailable ? localize('Price unavailable', 'Prix indisponible', 'Precio no disponible')
          : price && price !== '—' ? <><span>{total}{basis && ` · ${basis}`}</span><strong>{price}</strong></> : guidance}
      </div>}
    </div>
  );
}
