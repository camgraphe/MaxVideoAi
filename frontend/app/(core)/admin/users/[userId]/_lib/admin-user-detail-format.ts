const numberFormatter = new Intl.NumberFormat('fr-FR');
const currencyFormatter = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'USD', currencyDisplay:'narrowSymbol' });
const dateTimeFormatter = new Intl.DateTimeFormat('fr-FR', { timeZone:'Europe/Madrid', dateStyle: 'medium', timeStyle: 'short' });
const shortDateFormatter = new Intl.DateTimeFormat('fr-FR', { timeZone:'Europe/Madrid', dateStyle: 'medium' });

export function formatNumber(value: number) {
  return numberFormatter.format(value);
}

export function formatCurrency(amount: number) {
  return currencyFormatter.format(amount);
}

export function formatDateTime(value: string | null | undefined) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return dateTimeFormatter.format(date);
}

export function formatShortDate(value: string | null | undefined) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return shortDateFormatter.format(date);
}

export function truncateId(value: string) {
  if (value.length <= 16) return value;
  return `${value.slice(0, 8)}…${value.slice(-6)}`;
}
