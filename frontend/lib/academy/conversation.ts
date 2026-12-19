import type { AppLocale } from '@/i18n/locales';

export const exchangeLabels = {
  fr: { title: 'Exemple de conversation', idea: 'Vous', reply: 'Milo pourrait proposer', followup: 'Vous', copy: 'Copier le message', error: 'Sélectionnez le message pour le copier manuellement.' },
  en: { title: 'Example conversation', idea: 'You', reply: 'Milo might suggest', followup: 'You', copy: 'Copy message', error: 'Select the message to copy it manually.' },
  es: { title: 'Ejemplo de conversación', idea: 'Tú', reply: 'Milo podría proponer', followup: 'Tú', copy: 'Copiar mensaje', error: 'Selecciona el mensaje para copiarlo manualmente.' },
} satisfies Record<AppLocale, Record<string, string>>;
