import { CHECKOUT_GUARD_LIMITS as limits } from '@/server/checkout-guard-policy';
import { isCheckoutCaptchaConfigured } from '@/server/checkout-guard';
import { resolveEnabledCurrencies } from '@/lib/currency';
import { ReportRows } from '@/components/admin/reports/ReportSummary';

export function CheckoutGuardPolicy() {
  const captcha=isCheckoutCaptchaConfigured();
  return <section>
    <h2>Règles de paiement en vigueur</h2>
    <p className="ar-note">Les portefeuilles natifs préparent une session Stripe automatiquement. Modifier le montant avant validation,
      actualiser les boutons, réutiliser une session ou annuler une feuille de paiement ne crée aucune nouvelle session et ne compte pas comme un refus de carte.</p>
    <div className="ar-two">
      <ReportRows title="Création de sessions" rows={[
        ['Première recharge · CAPTCHA',`Après ${limits.firstTopupCaptcha} sessions ou montant libre`],
        ['Plafond initial',`${captcha?limits.firstTopupWithCaptcha:limits.firstTopupWithoutCaptcha} sessions / ${limits.windowSeconds/60} min`],
        ['Client existant · CAPTCHA',`Après ${limits.returningCaptcha} sessions`],
        ['Plafond par client',`${limits.returningHard} / ${limits.returningWindowSeconds/60} min`],
        ['Adresse IP · CAPTCHA',`Après ${limits.ipCaptcha} sessions`],
        ['Plafond par IP',`${limits.ipHard} / ${limits.windowSeconds/60} min`],
      ]}/>
      <ReportRows title="Cartes et configuration" rows={[
        ['Cartes distinctes refusées par compte',`${limits.distinctFailedCards} / ${limits.failedCardWindowSeconds/60} min`],
        ['Délai après expiration des sessions impayées',limits.failedCardCooldownSeconds/60+' min'],
        ['Refus par session impayée',limits.failedCardAttempts],
        ['Filtre Amex','Page Stripe uniquement'],
        ['CAPTCHA',captcha?'Configuré':'Indisponible · plafond réduit'],
        ['Devises activées',resolveEnabledCurrencies().map(value=>value.toUpperCase()).join(', ')],
      ]} description="Le réglage des règles Radar se fait dans Stripe."/>
    </div>
  </section>;
}
