import type { InfraCostAlertLevel } from '@/server/infra-costs';

const currencyFormatter = new Intl.NumberFormat('fr-FR', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 2,
});

const compactCurrencyFormatter = new Intl.NumberFormat('fr-FR', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 0,
});

const numberFormatter = new Intl.NumberFormat('fr-FR', {
  maximumFractionDigits: 2,
});

const integerFormatter = new Intl.NumberFormat('fr-FR', {
  maximumFractionDigits: 0,
});

const percentFormatter = new Intl.NumberFormat('fr-FR', {
  style: 'percent',
  maximumFractionDigits: 1,
});

const dateTimeFormatter = new Intl.DateTimeFormat('fr-FR', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'UTC',
});

export function formatUsd(value: number, options: { compact?: boolean } = {}): string {
  return (options.compact ? compactCurrencyFormatter : currencyFormatter).format(value);
}

export function formatNumber(value: number, options: { integer?: boolean } = {}): string {
  return (options.integer ? integerFormatter : numberFormatter).format(value);
}

export function formatGb(value: number): string {
  return `${formatNumber(value)} Go`;
}

export function formatDateTime(value: string): string {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return dateTimeFormatter.format(parsed);
}

export function formatPercent(value: number): string {
  return percentFormatter.format(value);
}

export function formatAlertLevel(level: InfraCostAlertLevel): string {
  if (level === 'critical') return 'Critique';
  if (level === 'warning') return 'Vigilance';
  return 'Normal';
}

export function alertTone(level: InfraCostAlertLevel): 'success' | 'warning' | 'error' | 'default' {
  if (level === 'critical') return 'error';
  if (level === 'warning') return 'warning';
  if (level === 'ok') return 'success';
  return 'default';
}

export function truncateId(value: string): string {
  if (value.length <= 18) return value;
  return `${value.slice(0, 9)}...${value.slice(-6)}`;
}
