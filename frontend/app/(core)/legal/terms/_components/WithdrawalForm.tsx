import type { AppLocale } from '@/i18n/locales';
import { readPublicLegalProvider } from '@/server/public-legal-provider';

const form = {
  en: {
    title: 'Model withdrawal form', to: 'To', country: 'Spain',
    notice: 'Complete and return this form only if you wish to withdraw from the contract.',
    text: 'I/We hereby give notice that I/we withdraw from the contract for the following service or digital content …',
    fields: ['Order date and reference if available', 'Consumer name(s)', 'Consumer address(es)', 'Signature(s) if sent on paper', 'Date'],
  },
  fr: {
    title: 'Formulaire type de rétractation', to: 'À l’attention de', country: 'Espagne',
    notice: 'Complétez et renvoyez ce formulaire uniquement si vous souhaitez vous rétracter.',
    text: 'Je vous notifie / Nous vous notifions ma / notre rétractation du contrat portant sur le service ou contenu numérique suivant …',
    fields: ['Date de la commande et référence si disponible', 'Nom des consommateurs concernés', 'Adresse de chaque consommateur', 'Signature en cas d’envoi papier', 'Date'],
  },
  es: {
    title: 'Modelo de formulario de desistimiento', to: 'A la atención de', country: 'España',
    notice: 'Rellena y envía este formulario solo si deseas desistir del contrato.',
    text: 'Por la presente comunico / comunicamos que desisto / desistimos del contrato relativo al siguiente servicio o contenido digital …',
    fields: ['Fecha del pedido y referencia si se conoce', 'Nombre de cada consumidor', 'Domicilio de cada consumidor', 'Firma si se presenta en papel', 'Fecha'],
  },
};

export function WithdrawalForm({ locale }: { locale: AppLocale }) {
  const copy = form[locale];
  const provider = readPublicLegalProvider(locale);
  return (
    <section id="withdrawal-form" className="space-y-2 break-words rounded-card border border-border p-4">
      <h4 className="font-semibold">{copy.title}</h4>
      <p>{copy.notice}</p>
      <p>
        {copy.to} {provider.name} (MaxVideoAI), {provider.address}, {copy.country}.{' '}
        <a className="underline" href={`mailto:${provider.email}`}>{provider.email}</a>
      </p>
      <p>{copy.text}</p>
      <ul>{copy.fields.map((field) => <li key={field}>{field} …</li>)}</ul>
    </section>
  );
}
