import { ArrowUpRight, Clapperboard, MessageCircle, Sparkles } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import type { AppLocale } from '@/i18n/locales';
import { getMcpInternalLink } from '@/lib/mcp-internal-links';
import { EDITORIAL_COPY as C } from '../_lib/best-for-editorial-copy';

export function BestForCreatePaths({ locale, usecase, mcpPublication }: {
  locale: AppLocale;
  usecase?: string;
  mcpPublication?: Parameters<typeof getMcpInternalLink>[2];
}) {
  const multiShot = usecase === 'multi-shot-video';
  const paths = [
    { href: '/app' as const, title: C.create[locale], body: C.createBody[locale], Icon: Clapperboard },
    {
      href: '/studio' as const,
      title: (multiShot ? C.editShots : C.studio)[locale],
      body: (multiShot ? C.editShotsBody : C.studioBody)[locale],
      Icon: Sparkles,
    },
    ...(getMcpInternalLink(locale, 'comparison', mcpPublication)
      ? [{ href: '/mcp' as const, title: C.assistant[locale], body: C.assistantBody[locale], Icon: MessageCircle }]
      : []),
  ];
  return <section className="bf-create" aria-labelledby="bf-create-title">
    <h2 id="bf-create-title">{C.createTitle[locale]}</h2>
    <div className="bf-create-grid">{paths.map(({ href, title, body, Icon }) => <Link key={href}
      href={multiShot && href === '/studio' ? { pathname: href, hash: 'change-a-shot' } : href}
      currentLocale={locale} className="bf-create-path">
      <Icon size={26} strokeWidth={1.5} aria-hidden /><h3>{title}<ArrowUpRight size={19} aria-hidden /></h3><p>{body}</p>
    </Link>)}</div>
    <p className="bf-fineprint">{C.costs[locale]} <Link href="/pricing">{locale === 'fr' ? 'Tarifs' : locale === 'es' ? 'Precios' : 'Pricing'} →</Link></p>
  </section>;
}
