import {studioConversationTrialEnabled} from '@/server/studio/conversation-trial';
import {trialSourceAvailability} from '@/server/studio/conversation-trial-sources';
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { HeaderBar } from "@/components/HeaderBar";
import { AppSidebar } from "@/components/AppSidebar";
import { isStudioCharacterEnabled } from '@/server/studio/feature-access';
import { resolveStudioPageAccess } from "@/server/studio/access";
import { readImageConversationProject } from "@/server/studio/image-conversation-repository";
import StudioPreviewAccess from "../../_components/StudioPreviewAccess.client";
import StudioImageConversation from "./StudioImageConversation.client";
import {assertTimelineExportWorkerLauncherConfigured} from '@/server/timeline-exports/ecs-runner';
import {loadStudioExampleEntry} from '@/server/studio-example-entry';
import mobileStyles from './studio-mobile.module.css';
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Studio | MaxVideoAI",
  robots: { index: false, follow: false },
};
export default async function StudioConversationPage({
  params,
  searchParams,
}: {
  params: Promise<{ projectId: string }>;
  searchParams: Promise<{starter?: string | string[];example?: string | string[]}>;
}) {
  if (process.env.STUDIO_IMAGE_CONVERSATION_ENABLED !== "true") notFound();
  const access = await resolveStudioPageAccess();
  if (!access.ok && access.status === 404) notFound();
  const { projectId } = await params;
  const project = access.ok
    ? await readImageConversationProject(access.userId, projectId).catch(
        () => null,
      )
    : null;
  if (access.ok && !project) notFound();
  const query = await searchParams;
  const example = access.ok && query.example !== undefined ? await loadStudioExampleEntry(query.example) : null;
  if (access.ok && query.example !== undefined && !example) notFound();
  const localQa =
    process.env.NODE_ENV !== "production" &&
    process.env.STUDIO_INTEGRATION_RUNTIME === "1";
  const trial = access.ok && studioConversationTrialEnabled(access.userId);
  const sources = await trialSourceAvailability(trial && access.ok && !!project);
  const exportsEnabled = process.env.STUDIO_CONVERSATION_ACTIONS_ENABLED === 'true' && process.env.STUDIO_CONVERSATION_EDITING_ENABLED === 'true' && process.env.STUDIO_CONVERSATION_EXPORTS_ENABLED === 'true';
  let exportAvailable = false;
  if (exportsEnabled) {try {assertTimelineExportWorkerLauncherConfigured();exportAvailable = true;} catch {/* No export control without a configured canonical renderer. */}}
  return (
    <div data-studio-mobile-shell={access.ok && project ? '' : undefined} className={`flex h-[calc(100dvh-var(--app-bottom-nav-height,0px))] flex-col overflow-hidden bg-bg ${access.ok && project ? mobileStyles.shell : ''}`}>
      <HeaderBar localQa={localQa} />
      <div className="flex min-h-0 min-w-0 flex-1 flex-col md:flex-row">
        <AppSidebar />
        <main className="min-h-0 min-w-0 flex-1 overflow-hidden">
          {access.ok && project ? (
            <StudioImageConversation
              key={`${access.userId}:${projectId}`}
              starter={query.starter}
              example={example??undefined}
              projectId={projectId}
              accountKey={access.userId}
              projectName={project.name}
              localQa={localQa}
              trial={trial}
              web={sources.web}
              pageIdeas={sources.pageIdeas}
              mediaEnabled={process.env.STUDIO_CONVERSATION_ACTIONS_ENABLED === 'true' && process.env.STUDIO_CONVERSATION_MEDIA_ENABLED === 'true'}
              characterEnabled={isStudioCharacterEnabled()}
              editingEnabled={process.env.STUDIO_CONVERSATION_ACTIONS_ENABLED === 'true' && process.env.STUDIO_CONVERSATION_EDITING_ENABLED === 'true'}
              exportsEnabled={exportsEnabled}
              exportAvailable={exportAvailable}
            />
          ) : (
            <StudioPreviewAccess
              visitor={!access.ok && access.status === 401}
            />
          )}
        </main>
      </div>
    </div>
  );
}
