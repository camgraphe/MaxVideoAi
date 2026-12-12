import Image from 'next/image';
import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { ChatGptPluginListing } from '@/components/marketing/mcp/ChatGptPluginListing';
import { McpDirectoryInstallLink } from '@/components/marketing/mcp/McpDirectoryInstallLink.client';
import { McpIntegrationMark } from '@/components/marketing/mcp/McpIntegrationMark';
import type { AppLocale } from '@/i18n/locales';
import { guideLabels, guideMedia, guideMediaPath, guideText } from '../_content/guide-presentation';
import type { IntegrationPageCopy } from '../_lib/integration-copy';

const screenshot = {
  en: 'View a reply in ChatGPT',
  fr: 'Voir une réponse dans ChatGPT',
  es: 'Ver una respuesta en ChatGPT',
};

export function ChatGptGuideOpening({ copy, listing, locale }: {
  copy: IntegrationPageCopy; listing: string; locale: AppLocale;
}) {
  const label = guideLabels[locale];
  const text = guideText[locale].chatgpt;
  const capture = guideMedia.chatgpt;
  const source = `${guideMediaPath}/${capture.image}`;
  return (
    <header className="guide-opening guide-plugin-opening">
      <div className="container-page">
        <nav className="guide-crumb" aria-label={label.hub}>
          <Link href={copy.hero.backHref}>{label.hub}</Link><span aria-hidden="true">/</span><span>{copy.clientLabel}</span>
        </nav>
        <div className="guide-opening-grid">
          <div className="guide-intro">
            <div className="guide-identity">
              <McpIntegrationMark integration="chatgpt" size={30} className="h-8 w-8" />
              <span>{text.kind}</span>
            </div>
            <h1>{copy.hero.title}</h1>
            <p className="guide-lede">{copy.hero.intro}</p>
            <div className="guide-actions">
              <a className="guide-text-link" href="#first-video">{label.first} ↓</a>
              <figure className="guide-native-capture guide-reply">
                <a href={source}>
                  <span><Image src={source} width={capture.width} height={capture.height} alt={text.caption}
                    priority fetchPriority="high" sizes="160px" /></span>
                  {screenshot[locale]} <ArrowUpRight size={14} aria-hidden="true" />
                </a>
              </figure>
            </div>
          </div>
          <ChatGptPluginListing locale={locale}>
            <McpDirectoryInstallLink href={listing} client="chatgpt" locale={locale}>{text.action}</McpDirectoryInstallLink>
          </ChatGptPluginListing>
        </div>
      </div>
    </header>
  );
}
