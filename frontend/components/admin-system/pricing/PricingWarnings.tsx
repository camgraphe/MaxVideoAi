'use client';

import { AdminNotice } from '@/components/admin-system/feedback/AdminNotice';

const messages=new Map([
  ['Billing product database is unavailable; no product can be edited.','Catalogue indisponible. Les modifications sont suspendues.'],
  ['Membership database is unavailable; showing defaults only.','Archives indisponibles. Seuls les réglages par défaut sont visibles.'],
  ['Pricing policy database is unavailable; showing versioned policy only; effective customer quotes unavailable.','Base de tarifs indisponible. Seules les règles versionnées sont visibles. Les devis clients sont indisponibles.'],
  ['This billing product will be activated.','Ce produit sera activé.'],
  ['This billing product will be deactivated.','Ce produit sera désactivé.'],
  ['The customer-facing billing product label will change.','Le nom présenté aux clients changera.'],
  ['The billing product currency will change.','La devise changera.'],
  ['Processing rows are reference examples, not exhaustive costs. Actual duration, dimensions and target resolution determine the quote. Existing paid snapshots are unchanged.',
    'Le devis dépend de la durée, des dimensions et de la résolution cible. Les exemples ci-dessous sont indicatifs. Les commandes déjà payées restent inchangées.'],
]);

function translateWarning(message:string) {
  const match=message.match(/^Video price is the greater of the product minimum and the source processing estimate × coefficient \(([^()]+)\)\.$/);
  if(match) return `Le prix vidéo correspond au plus grand des deux montants, le minimum ou le coût estimé multiplié par le coefficient (${match[1]}).`;
  return messages.get(message) ?? message;
}

export function PricingWarnings({warnings}:{warnings: string[]}) {
  if (!warnings.length) return null;
  return <div className="pc-warnings"><AdminNotice tone="warning">
    <ul className="space-y-1">
      {Array.from(new Set(warnings)).map(warning=><li key={warning}>{translateWarning(warning)}</li>)}
    </ul>
  </AdminNotice></div>;
}
