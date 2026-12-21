import { compareScenarioChips } from '../_lib/compare-pricing-copy';
import { Fragment } from 'react';
import { ArrowRight } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { CompareSideHeading } from './CompareSideHeading';
import { getCompareEditorialCopy, getCompareDetailActions } from '../_lib/compare-editorial-copy';
import type { AppLocale } from '@/i18n/locales';
import { formatEngineName, parseResolutionLabel } from '../_lib/compare-page-helpers';
import type { ComparePricingDisplay, EngineCatalogEntry } from '../_lib/compare-page-types';
import type { ComparePageOverride } from '../_lib/compare-page-overrides-types';

type ComparePricingQuickSectionProps = {
  activeLocale: AppLocale;
  priceSnapshotAt: string;
  pricingCreditLink?: ComparePageOverride['pricingCreditLink'];
  left: EngineCatalogEntry;
  leftPricingDisplay: ComparePricingDisplay;
  right: EngineCatalogEntry;
  rightPricingDisplay: ComparePricingDisplay;
};

function getPricingLines(display: ComparePricingDisplay) {
  const lines = [display.headline, ...(display.secondaryLines ?? (display.subline ? [display.subline] : []))];
  return Array.from(new Set(lines.filter(Boolean)));
}

export function ComparePricingQuickSection({
  activeLocale, priceSnapshotAt,
  pricingCreditLink,
  left,
  leftPricingDisplay,
  right,
  rightPricingDisplay,
}: ComparePricingQuickSectionProps) {
  const pricingCopy = getCompareEditorialCopy(activeLocale);
  const actions = getCompareDetailActions(activeLocale);
  const copy = { title: pricingCopy.pricing, subtitle: pricingCopy.priceNote };
  const sides = [
    { entry: left, display: leftPricingDisplay },
    { entry: right, display: rightPricingDisplay },
  ];
  const rows = sides.map(({ display }) => display.quoteUnavailable ? [] : display.priceRows ?? []);
  const resolutions = [...new Set(rows.flat().map(row => row.resolution))]
    .sort((a, b) => (parseResolutionLabel(a) ?? Infinity) - (parseResolutionLabel(b) ?? Infinity));
  const perVideo = activeLocale === 'fr' ? 'par vidéo' : activeLocale === 'es' ? 'por video' : 'per video';
  const unavailable = {
    fr: 'Le devis actuel ne peut pas être confirmé. Vérifiez les réglages dans l’app avant de générer.',
    es: 'No se puede confirmar el precio actual. Revisa los ajustes en la app antes de generar.',
    en: 'The current quote could not be confirmed. Check your settings in the app before generating.',
  }[activeLocale];

  const resolutionLabel = { en: 'Resolution', fr: 'Résolution', es: 'Resolución' }[activeLocale];
  const missing = { en: 'No quote', fr: 'Sans devis', es: 'Sin precio' }[activeLocale];

  return (
    <section id="pricing" className="compare-price-panel">
      <div className="compare-price-intro">
        <h2 className="compare-chapter">{copy.title}</h2>
        <p className="compare-summary">{copy.subtitle}</p>
        {resolutions.length > 0 && (
          <fieldset className="compare-price-unit">
            <legend className="sr-only">{{ fr: 'Unité de prix', es: 'Unidad de precio', en: 'Price unit' }[activeLocale]}</legend>
            <label>
              <input className="sr-only" type="radio" name="compare-price-unit" value="clip" defaultChecked />
              {{ fr: 'Par vidéo', es: 'Por video', en: 'Per video' }[activeLocale]}
            </label>
            <label>
              <input className="sr-only" type="radio" name="compare-price-unit" value="second" />
              {{ fr: 'Par seconde', es: 'Por segundo', en: 'Per second' }[activeLocale]}
            </label>
          </fieldset>
        )}
      </div>
      <table className="compare-prices">
        <thead>
          <tr>
            {sides.map(({ entry, display }, side) => (
              <Fragment key={entry.modelSlug}>
                {side === 1 && <th scope="col" className="compare-resolution">{resolutionLabel}</th>}
                <th scope="col">
                  <CompareSideHeading entry={entry} name={formatEngineName(entry)} />
                  <span className="compare-settings">{compareScenarioChips(display, activeLocale).join(' · ')}</span>
                </th>
              </Fragment>
            ))}
          </tr>
        </thead>
        <tbody>
          {(resolutions.length ? resolutions : ['—']).map((resolution, index) => (
            <tr key={resolution}>
              {sides.map(({ entry, display }, side) => {
                const price = rows[side].find(row => row.resolution === resolution);
                return (
                  <Fragment key={entry.modelSlug}>
                    {side === 1 && <th scope="row">{resolution}</th>}
                    {rows[side].length ? (
                      <td>
                        {price ? <div className="compare-quote">
                          <strong>{price.totalPrice}</strong>
                          <small>{perVideo}</small>
                          <span>{price.unitPrice}</span>
                        </div> : <span title={missing}>—<span className="sr-only">{missing}</span></span>}
                      </td>
                    ) : index === 0 && (
                      <td rowSpan={resolutions.length || 1} className="compare-price-note">
                        {getPricingLines(display).map(line => <p key={line}>{line}</p>)}
                        {display.quoteUnavailable && <small>{unavailable}</small>}
                      </td>
                    )}
                  </Fragment>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="compare-price-next">
        <p><span>{activeLocale === 'fr' ? 'Estimation en USD · relevé généré le' : activeLocale === 'es' ? 'Estimación en USD · instantánea generada el' : 'USD estimate · snapshot generated'} <time dateTime={priceSnapshotAt}>{new Intl.DateTimeFormat(activeLocale, { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(priceSnapshotAt))}</time></span></p>
        <div className="flex shrink-0 flex-wrap items-center gap-x-6 gap-y-2">
          {pricingCreditLink ? <Link href={pricingCreditLink.href}>{pricingCreditLink.label}<ArrowRight size={16} aria-hidden="true" /></Link> : null}
          <Link href="/pricing">{actions.priceLink}<ArrowRight size={16} aria-hidden="true" /></Link>
        </div>
      </div>
    </section>
  );
}
