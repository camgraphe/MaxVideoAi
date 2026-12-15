import { ReportSummary } from '@/components/admin/reports/ReportSummary';
import { PROVIDER_LABELS } from '@/lib/video-purchase-decision';
import novemberAudit from '../_lib/wan-replay-2026-11-27.json';
import { loadWanPrimeReplay } from '../_lib/wan-replay';

const usd = (micros: number, digits = 2) => (micros / 1e6).toLocaleString('fr-FR', {
  style: 'currency', currency: 'USD', currencyDisplay:'narrowSymbol', minimumFractionDigits: digits, maximumFractionDigits: digits,
});

export async function WanReplay({ requested }: { requested: boolean }) {
  const result = requested ? await loadWanPrimeReplay().catch(() => null) : novemberAudit;
  const savings = result ? result.baselineMicros - result.purchaseMicros : 0;
  return (
    <section id="wan-replay" className="mt-6" aria-label="Historique Wan Prime">
      <header className="ar-line">
        <h2>Simulation Wan Prime</h2>
        <div className="ad-switch">
          <a aria-current={!requested?'page':undefined} href="?view=settings#wan-replay">Audit de novembre</a>
          <a aria-current={requested?'page':undefined} href="?view=settings&replay=wan-prime#wan-replay">30 derniers jours</a>
        </div>
      </header>
      {!result ? <p role="alert" className="ar-alert">Historique des achats indisponible.</p> : (
        <>
          <p className="ar-note">{result.startDay} au {new Date(Date.parse(result.endDay) - 86_400_000).toISOString().slice(0, 10)} · Madrid
            {' · '}{result.total} achats livrés payés avec le portefeuille, hors comptes internes.</p>
          <ReportSummary items={[
            {label:'Achats comparables',value:result.eligible},
            {label:'Trois offres sous le plafond',value:result.threeRoutes,tone:'purple'},
            {label:'Économies estimées',value:result.eligible?usd(savings):null,tone:savings<0?'red':'green'},
          ]}/>
          {result.eligible > 0 && (
            <div className="mt-4 space-y-3 text-sm">
              {([['Tarif Alibaba', result.baselineMicros], ['Meilleur prix éligible', result.purchaseMicros]] as const).map(([label, amount],index) => (
                <div key={label}>
                  <div className="flex justify-between gap-2"><span>{label}</span><strong>{usd(amount,3)}</strong></div>
                  <div className="mt-1 h-2 overflow-hidden rounded-full bg-surface-2">
                    <div className="h-full" style={{background:index?'var(--ad-teal)':'var(--ad-accent)',
                      width: amount / Math.max(1,result.baselineMicros,result.purchaseMicros) * 100 + '%'}}/>
                  </div>
                </div>
              ))}
              <p>Premier choix · {Object.entries(result.firstChoices).map(([provider, jobs]) =>
                (PROVIDER_LABELS[provider as keyof typeof PROVIDER_LABELS] ?? provider) + ' (' + jobs + ')').join(' · ')}</p>
              <p>Demandes éligibles · {result.modes.t2v} texte · {result.modes.i2v} première image · {result.modes.ref2v} références image</p>
            </div>
          )}
          <p className="ar-note">Achats écartés · {result.outsideCoverage} hors pilote · {result.missingFacts} données ou devise manquantes
            {' · '}{result.overCeiling} au-dessus du plafond. Estimation selon les tarifs publiés, l’accès Gold,
            les fournisseurs disponibles et le plafond enregistré pour chaque achat.</p>
        </>
      )}
    </section>
  );
}
