'use client';
import { useEffect } from 'react';
import { trackComparison } from '../_lib/compare-analytics';
import type { AppLocale } from '@/i18n/locales';

export function CompareInteractionTracking({ locale }: { locale: AppLocale }) {
  useEffect(() => {
    const header = document.querySelector('.marketing-site > header');
    if (!header) return;
    const sync = () => header.toggleAttribute('data-duel-scrolled', window.scrollY > 24);
    sync();
    window.addEventListener('scroll', sync, { passive: true });
    return () => {
      window.removeEventListener('scroll', sync);
      header.removeAttribute('data-duel-scrolled');
    };
  }, []);

  useEffect(() => {
    const root = document.getElementById('comparison-detail');
    if (!root) return;
    const onToggle = (event: Event) => {
      if (!(event.target instanceof HTMLDetailsElement) || !event.target.open) return;
      const section = event.target.dataset.comparisonSection;
      if (section) trackComparison({ action: 'details_open', section, locale });
    };
    root.addEventListener('toggle', onToggle, true);
    return () => root.removeEventListener('toggle', onToggle, true);
  }, [locale]);
  return null;
}
