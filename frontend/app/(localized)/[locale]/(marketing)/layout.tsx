import '@/styles/marketing-redesign.css';
import '@/styles/marketing-cinema.css';
import '@/styles/marketing-navigation.css';
import { MarketingMotion } from '@/components/marketing/MarketingMotion.client';
import { MarketingFooter } from '@/components/marketing/MarketingFooter';
import { MarketingNav } from '@/components/marketing/MarketingNav';
import { getMarketingHeaderNavigation, marketingFooterNavigation } from '@/config/public-marketing-navigation';
import { isCreatorRewardsEnabled } from '@/config/creator-rewards';
import { DeferredPublicSessionWatchdog } from '@/components/auth/DeferredPublicSessionWatchdog';

type MarketingLayoutProps = {
  children: React.ReactNode;
  params?: Promise<{ locale: string }>;
};

export default async function MarketingLayout({ children, params }: MarketingLayoutProps) {
  const locale = (await params)?.locale;
  const marketingHeaderNavigation = getMarketingHeaderNavigation(locale, isCreatorRewardsEnabled());
  return (
    <div className="marketing-site flex min-h-screen flex-col bg-bg">
      <DeferredPublicSessionWatchdog />
      <MarketingNav navigation={marketingHeaderNavigation} />
      <MarketingMotion />
      <main className="flex-1">{children}</main>
      <MarketingFooter navigation={marketingFooterNavigation} />
    </div>
  );
}
