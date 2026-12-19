import NextLink from 'next/link';
import { ArrowRight } from 'lucide-react';
import { STUDIO_SOL_CREDITS_PER_DOLLAR, STUDIO_SOL_MONTHLY_CREDITS, STUDIO_SOL_PACK_CENTS } from '@/lib/studio/assistance-contract';
import styles from './studio-director.module.css';

export function StudioCreditPacks({ entryHref }: { entryHref: string }) {
  const format = new Intl.NumberFormat('en-US');
  return <aside className={styles.creditBand} aria-label="Milo credits and prices">
    <div>
      <h3>{format.format(STUDIO_SOL_MONTHLY_CREDITS)} Milo credits included each month</h3>
      <p>Standard and Max share one balance. Usage varies by request. No automatic refills.</p>
    </div>
    <ul aria-label="Optional Milo credit packs">
      {STUDIO_SOL_PACK_CENTS.map(cents => <li key={cents}>
        <strong>${cents/100}</strong>
        <span>{format.format(cents * STUDIO_SOL_CREDITS_PER_DOLLAR / 100)} credits</span>
      </li>)}
    </ul>
    <NextLink className={styles.topUp} prefetch={false} href={`${entryHref}&panel=credits`}
      data-analytics-event="cta_click" data-analytics-cta-name="studio_credit_packs"
      data-analytics-cta-location="studio_modes" data-analytics-target-family="studio">
      Add Milo credits <ArrowRight size={16} aria-hidden/>
    </NextLink>
  </aside>;
}
