import Image from 'next/image';
import { getMcpClientActionConfig, getMcpPublicIntegrationPaths } from '@/lib/mcp-integration-registry';
import { getMcpInternalLink, getMcpDocsLink } from '@/lib/mcp-internal-links';
import { words, type Language } from './locale';
import { Path } from './Paths';
import { ChatGptPluginListing } from '@/components/marketing/mcp/ChatGptPluginListing';

const tools = [
  ['claude', 'Claude', '/brand/partners/anthropic/claude-mark-light.svg'],
  ['codex', 'Codex', '/media/mcp/hub-redesign/codex.png'],
  ['openclaw', 'OpenClaw', '/brand/partners/mcp/openclaw-mark.svg'],
  ['n8n', 'n8n', '/brand/partners/mcp/n8n-mark.svg'],
  ['glama', 'Glama', '/media/mcp/hub-redesign/glama.svg'],
] as const;

export function Connections({ locale }: Language) {
  const t = words(locale);
  const client = getMcpClientActionConfig('chatgpt');
  const hub = getMcpInternalLink(locale,'home');
  const docs = getMcpDocsLink(locale,'hub');
  const published = getMcpPublicIntegrationPaths();
  if (!hub || !published.includes('/integrations/chatgpt')) return null;
  return (
    <section className="mv-panel mv-plugin" id="connections" aria-labelledby="plugin-heading">
      <div className="mv-connect">
        <div className="mv-editorial">
          <div className="mv-brandline">
            <Image src="/brand/partners/openai/openai-mark-light.svg" alt="" aria-hidden="true" width={21} height={21} loading="lazy" />
            ChatGPT Plugins <span>{t('New','Nouveau','Nuevo')}</span>
          </div>
          <h2 className="mv-heading" id="plugin-heading">{t('Make AI videos in ChatGPT.', 'Créez des vidéos IA dans ChatGPT.', 'Crea videos con IA en ChatGPT.')}</h2>
          <p>{t('Start with a script or photo in ChatGPT. Use the MaxVideoAI plugin to plan a shot, check the price and generate it with your MaxVideoAI credits.',
            'Vous avez un scénario ou une photo dans ChatGPT ? Avec le plugin MaxVideoAI, préparez un plan, vérifiez son prix et lancez la génération avec vos crédits MaxVideoAI.',
            'Empieza con un guion o una foto en ChatGPT. Con el plugin de MaxVideoAI puedes preparar una toma, consultar el precio y generarla con tus créditos de MaxVideoAI.')}</p>
          <Path locale={locale} className="mv-under" href="/integrations/chatgpt">
            {t('ChatGPT plugin guide', 'Guide du plugin ChatGPT', 'Guía del plugin de ChatGPT')} ↗
          </Path>
        </div>
        <ChatGptPluginListing locale={locale}>
          {client.deepLinkEnabled && client.deepLink && <a href={client.deepLink} rel="noopener noreferrer" target="_blank"
            data-analytics-event="cta_click" data-analytics-cta-location="home_connections" data-analytics-cta-name="chatgpt_plugin">
            {t('Install plugin', 'Installer le plugin', 'Instalar plugin')}</a>}
        </ChatGptPluginListing>
      </div>
      <div className="mv-connections" id="assistants">
        <div><h3><a href={hub.href}>{t('MCP integrations', 'Intégrations MCP', 'Integraciones MCP')} ↗</a></h3>
          {docs && <a className="mv-under" href={docs.href}>{t('Set up the MaxVideoAI MCP server', 'Configurer le serveur MCP de MaxVideoAI', 'Configura el servidor MCP de MaxVideoAI')}</a>}
        </div>
        {tools.filter(([key]) => key === 'glama' || published.includes(`/integrations/${key}`)).map(([key, name, icon]) =>
          <Path key={key} href={'/integrations/' + key} locale={locale}><Image src={icon} width={32} height={32} alt="" aria-hidden="true" loading="lazy" />{name}</Path>)}
      </div>
    </section>
  );
}
