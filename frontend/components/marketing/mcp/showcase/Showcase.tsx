import type { ReactNode } from 'react';
import type { AppLocale } from '@/i18n/locales';
import {
  getMcpClientActionConfig,
  getMcpPublicIntegrationIds,
  getMcpDirectoryGuidePaths,
} from '@/lib/mcp-integration-registry';
import type { McpPublicationState } from '@/lib/mcp-publication';
import { getShowcaseProps, type GuideProps } from './copy';
import { PluginIntro } from './PluginIntro';
import { PluginCampaign } from './PluginCampaign';
import { PluginQuestions } from './PluginQuestions';
import { PluginLinks } from './PluginLinks';
import { ProjectIdeas } from './ProjectIdeas';
import { AccountHelp } from './AccountHelp';
import { ManualSetup } from './ManualSetup';
import { McpIntro } from './McpIntro';
import { McpTools } from './McpTools';
import { McpModels } from './McpModels';
import { McpEditing } from './McpEditing';
import { McpQuestions } from './McpQuestions';
import { Credits } from './Credits';
import { Guide } from './Guide.client';
import './showcase.css';

// Keep the original setup-only entry points available for a partial release.
// A listing or transport change must never leave a stale connection CTA.
export function liveGuide(locale: AppLocale, publication: McpPublicationState) {
  if (process.env.MAXVIDEOAI_PUBLIC_PAGES !== 'v3') return null;
  if (!publication.connectionAvailable || !publication.showPaidGenerationClaim || !publication.showReferenceClaim)
    return null;
  const listing = getMcpClientActionConfig('chatgpt');
  const publicIds = getMcpPublicIntegrationIds();
  if (
    !listing.deepLinkEnabled ||
    !listing.deepLink ||
    !['chatgpt', 'codex', 'claude', 'openclaw', 'n8n'].every((id) => publicIds.some((client) => client === id)) ||
    !getMcpDirectoryGuidePaths(true).includes('/integrations/glama')
  )
    return null;
  return getShowcaseProps(locale, listing.deepLink);
}

export type Proof = { assetSrc: string; alt: string; caption: string; eyebrow: string };
function viewer({ copy, locale, installHref }: GuideProps, hub: boolean, proof?: Proof | null) {
  const { film, ads, fizz, tools, models, plugin, match, setup } = copy;
  return {
    locale,
    installHref,
    hub,
    film,
    ads,
    fizz,
    match,
    install: plugin.action,
    guide: setup.mobileDoc,
    compare: models.comparison,
    hostProof: proof
      ? { assetSrc: proof.assetSrc, alt: proof.alt, caption: proof.caption, eyebrow: proof.eyebrow }
      : null,
    tools: hub ? tools : null,
    codex: copy.related.codex,
    claude: copy.related.claude,
  };
}

export function PluginGuide({ guide, checkpoint, children }: { guide: GuideProps; checkpoint?: string; children?: ReactNode }) {
  return (
    <Guide data={viewer(guide, false)} account={<AccountHelp {...guide} />} manual={<ManualSetup {...guide} />}>
      <link rel="preload" as="image" href="/media/mcp/showcase/ink-plugin.webp" fetchPriority="high" />
      <PluginIntro {...guide} />
      <ProjectIdeas {...guide} />
      <PluginCampaign {...guide} />
      <Credits copy={guide.copy} />
      {children}
      <PluginQuestions {...guide} />
      {checkpoint && (
        <aside data-mcp-connection-scope className="connection-scope pagewidth">
          <p>{checkpoint}</p>
        </aside>
      )}
      <PluginLinks {...guide} />
    </Guide>
  );
}

export function McpGuide({ guide, proof, children }: { guide: GuideProps; proof?: Proof | null; children?: ReactNode }) {
  return (
    <Guide data={viewer(guide, true, proof)}>
      <link rel="preload" as="image" href="/media/mcp/showcase/still-whale.jpg" fetchPriority="high" />
      <McpIntro {...guide} />
      <McpTools {...guide} />
      <McpModels {...guide} />
      <McpEditing {...guide} />
      <Credits copy={guide.copy} hub />
      {children}
      <McpQuestions {...guide} />
    </Guide>
  );
}

export type ViewerData = ReturnType<typeof viewer>;
