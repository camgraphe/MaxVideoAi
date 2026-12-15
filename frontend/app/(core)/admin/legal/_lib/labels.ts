export const documentLabels: Record<string,string> = {
  terms: 'Conditions d’utilisation',
  privacy: 'Confidentialité',
  cookies: 'Cookies',
  reference_rights: 'Droits de référence',
  age_attestation: 'Attestation d’âge',
};

export function documentLabel(key: string) {
  return Object.hasOwn(documentLabels, key) ? documentLabels[key] : key;
}
