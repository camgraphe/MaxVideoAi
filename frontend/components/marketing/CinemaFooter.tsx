import { useEffect, useRef } from 'react';
import { ArrowUp, ArrowUpRight, ChevronDown } from 'lucide-react';
import Image from 'next/image';
import { Link, type LocalizedLinkHref } from '@/i18n/navigation';
import { useI18n } from '@/lib/i18n/I18nProvider';
import { LanguageToggle } from './LanguageToggle';

type Entry = { key: string; label: string; href: LocalizedLinkHref; badgeLabel?: string };
type Props = Record<'models' | 'comparisons' | 'examples' | 'uses' | 'product' | 'company' | 'assistants', Entry[]> & {
  legal: { label: string; href: string; locale?: boolean }[];
  preferences: string;
  onPreferences: () => void;
};

export function CinemaFooter(props: Props) {
  const { locale } = useI18n();
  const t = (en: string, fr: string, es: string) => locale === 'fr' ? fr : locale === 'es' ? es : en;
  const menu = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const mobile = window.matchMedia('(max-width: 700px)');
    const sync = () => menu.current?.querySelectorAll('details').forEach(section => {
      section.open = !mobile.matches || section.contains(document.activeElement);
    });
    sync();
    mobile.addEventListener('change', sync);
    return () => mobile.removeEventListener('change', sync);
  }, []);

  const labels = {
    gallery: t('Examples', 'Exemples', 'Ejemplos'),
    pricing: t('Pay as you go', 'À l’usage', 'Pago por uso'),
    assistants: t('ChatGPT & MCP', 'ChatGPT et MCP', 'ChatGPT y MCP'),
  };
  const chat = props.assistants.find(item => item.key === 'chatgpt');
  const groups: { title: string; entries: Entry[] }[] = [
    { title: t('Models', 'Modèles', 'Modelos'), entries: props.models },
    { title: t('Compare', 'Comparer', 'Comparar'), entries: [
      ...props.comparisons,
      { key: 'scores', href: '/benchmarks', label: t('Model scorecards', 'Notes des modèles', 'Puntuaciones de modelos') },
    ] },
    { title: labels.gallery, entries: props.examples.map(item => item.key === 'magi'
      ? { ...item, label: t('MAGI-2 examples', 'Exemples MAGI-2', 'Ejemplos de MAGI-2') } : item) },
    { title: t('Use cases', 'Par usage', 'Usos'), entries: props.uses },
    { title: t('Tools & pricing', 'Outils et tarifs', 'Herramientas y precios'), entries: [
      { key: 'studio', href: '/studio', label: 'Studio' }, ...props.product,
    ] },
    { title: chat ? labels.assistants : 'MCP', entries: props.assistants.length ? [
      ...(chat ? [{...chat, label: t('ChatGPT plugin', 'Plugin ChatGPT', 'Plugin de ChatGPT')}] : []),
      { key: 'mcp', href: '/mcp', label: t('MCP integrations', 'Intégrations MCP', 'Integraciones MCP') },
      { key: 'docs', href: { pathname: '/docs/[slug]', params: { slug: 'mcp' } },
        label: t('MCP server setup', 'Configurer le serveur MCP', 'Configurar el servidor MCP') },
      ...props.assistants.filter(item => item !== chat && item.key !== 'glama'),
      { key: 'glama', href: '/integrations/glama', label: 'Glama' },
    ] : [] },
    { title: t('Resources', 'Ressources', 'Recursos'), entries: props.company },
  ];

  return <footer className="mv-directory">
    <div className="container-page">
      <div className="mv-directory-top">
        <Link href="/" currentLocale={locale} prefetch={false}>
          <Image src="/assets/branding/logo-mark.svg" width={30} height={30} alt="" aria-hidden="true" />MaxVideoAI
        </Link>
        <Link href="/app" currentLocale={locale} prefetch={false}
          data-analytics-event="cta_click" data-analytics-cta-location="marketing_footer"
          data-analytics-cta-name="footer_start_app" data-analytics-target-family="app">
          {t('Create a video', 'Créer une vidéo', 'Crear un video')} <ArrowUpRight size={16} aria-hidden />
        </Link>
      </div>
      <nav className="mv-directory-shortcuts" aria-label={t('Quick links', 'Accès rapide', 'Accesos rápidos')}>
        <Link href="/examples" prefetch={false}>{labels.gallery}</Link>
        <Link href="/pay-as-you-go-ai-video-generator" prefetch={false}>{labels.pricing}</Link>
        {chat && <Link href={chat.href} prefetch={false}>ChatGPT</Link>}
        {!!props.assistants.length && <Link href="/mcp" prefetch={false}>MCP</Link>}
      </nav>
      <div ref={menu} className="mv-directory-groups">
        {groups.filter(group => group.entries.length).map(({title, entries}) =>
          <details key={title} open>
            <summary>{title} <ChevronDown size={16} aria-hidden /></summary>
            <nav aria-label={title}>
              {entries.map(item => <Link key={item.key} href={item.href} currentLocale={locale} prefetch={false}
                {...(item.key === 'mcp' ? { 'data-analytics-event': 'cta_click', 'data-analytics-cta-name': 'footer_mcp', 'data-analytics-cta-location': 'marketing_footer' } : {})}>
                {item.label}{item.badgeLabel && <> <span className="marketing-new-badge">{item.badgeLabel}</span></>}
              </Link>)}
            </nav>
          </details>)}
      </div>
      <div className="mv-directory-end">
        <span>© MaxVideoAI</span>
        {props.legal.map(item => <Link key={item.href} href={item.href} currentLocale={locale}
          prefetch={false} locale={item.locale === true ? undefined : false}>{item.label}</Link>)}
        <button type="button" onClick={props.onPreferences}>{props.preferences}</button>
        <LanguageToggle variant="icon" />
        <button type="button" onClick={() => {
          document.querySelector<HTMLElement>('.marketing-site > header a:has(img)')?.focus({ preventScroll: true });
          window.scrollTo({ top: 0, behavior: 'instant' });
        }}>{t('Back to top', 'Haut de page', 'Volver arriba')} <ArrowUp size={14} aria-hidden /></button>
      </div>
    </div>
  </footer>;
}
