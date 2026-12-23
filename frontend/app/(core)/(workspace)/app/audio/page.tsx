import { AppCreationContent } from '@/components/app/AppCreationContent';
import type { Metadata } from 'next';

import { HeaderBar } from '@/components/HeaderBar';
import { AppSidebar } from '@/components/AppSidebar';
import { isCreatorExecutionEnabled } from '@/server/tools/creator-execution-gates';
import { isCreatorToolPublic } from '@/lib/toolbox/creator-availability';
import { isLyria4Configured } from '@/server/audio/providers/gemini-lyria';
import AudioCreationWorkspace from './AudioCreationWorkspace';

export const metadata: Metadata = {
  title: 'Generate Audio – MaxVideoAI Workspace',
  description: 'Add cinematic sound design, ambient score, and optional voice-over to your videos inside the MaxVideoAI workspace.',
  robots: {
    index: false,
    follow: true,
  },
};

export const dynamic = 'force-dynamic';

export default function AudioGeneratePage() {
  return (
    <div className="flex min-h-screen flex-col bg-bg">
      <HeaderBar />
      <div className="flex flex-1 min-w-0 flex-col md:flex-row">
        <AppSidebar />
        <AppCreationContent>
          <AudioCreationWorkspace lyria4Enabled={isLyria4Configured()} lipSyncEnabled={isCreatorExecutionEnabled() && isCreatorToolPublic('lip-sync')} />
        </AppCreationContent>
      </div>
    </div>
  );
}

