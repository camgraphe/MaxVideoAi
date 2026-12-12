import type { ComponentProps } from 'react';
import { localizeMarketingHref } from '@/lib/i18n/marketing-locale-switch';
import type { Language } from './locale';

// Locale routing also translates dynamic detail pages and preserves fragments.
export function Path({ locale, href, ...rest }: Language & Omit<ComponentProps<'a'>, 'href'> & { href: string }) {
  return <a {...rest} href={localizeMarketingHref(href, locale)} />;
}
