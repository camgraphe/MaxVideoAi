import '@/styles/marketing-redesign.css';
import '@/styles/marketing-public.css';
import '@/styles/marketing-navigation.css';
import '@/styles/marketing-edition.css';
import '@/styles/marketing-dropdowns.css';
import '@/styles/marketing-pages.css';
import '@/styles/marketing-tool-guides.css';
import { normalizeAppLocale } from '@/i18n/locales';
import { cinemaHeader, cinemaFooter } from '@/config/cinema-navigation';
import { MarketingMotion } from '@/components/marketing/MarketingMotion.client';
import { MarketingFooter } from '@/components/marketing/MarketingFooter';
import { MarketingNav } from '@/components/marketing/MarketingNav';
import { marketingFooterNavigation as baseFooter, marketingHeaderNavigation as baseHeader } from '@/config/public-marketing-navigation';
import { DeferredPublicSessionWatchdog } from '@/components/auth/DeferredPublicSessionWatchdog';

export default async function MarketingLayout({ children, params }: {
  children: React.ReactNode;
  // Unprefixed English routes also reuse this layout without a locale segment.
  params?: Promise<{ locale: string }>;
}) {
  const locale = normalizeAppLocale((await params)?.locale);
  const refreshMenu = process.env.MAXVIDEOAI_SITE_NAV === 'v3';
  const marketingHeaderNavigation = refreshMenu ? cinemaHeader(locale) : baseHeader;
  const marketingFooterNavigation = process.env.MAXVIDEOAI_SITE_FOOTER === 'v3' ? cinemaFooter(locale) : baseFooter;
  return (
    <div className="marketing-site flex min-h-screen flex-col bg-bg" data-menu={refreshMenu ? 'v3' : undefined}
      data-pages={process.env.MAXVIDEOAI_PUBLIC_PAGES === 'v3' ? 'v3' : undefined}>
      <DeferredPublicSessionWatchdog />
      <MarketingNav navigation={marketingHeaderNavigation} />
      <MarketingMotion />
      <main className="flex-1">{children}</main>
      <MarketingFooter navigation={marketingFooterNavigation} />
    </div>
  );
}
