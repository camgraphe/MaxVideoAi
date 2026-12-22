import type { FalQueueReceipt } from '@/lib/fal-queue-receipt';
import type {NativeFluxDraftSubmission} from '@/server/flux-draft-provenance';
import type { QueueStatus } from '@fal-ai/client';
import type { SoraRequest } from '@/lib/sora';
import type { MaxVideoProviderElement } from '@/lib/video-provider-elements';
import type { ResultProviderMode } from '@/types/providers';
import type { VideoAsset } from '@/types/render';

export type GenerateAttachment = {
  name: string;
  type: string;
  size: number;
  kind?: 'image' | 'video' | 'audio';
  slotId?: string;
  label?: string;
  url?: string;
  dataUrl?: string;
  width?: number | null;
  height?: number | null;
  durationSec?: number | null;
  assetId?: string;
};

export type GeneratePayload = {
  /** Server materialization only; never copied from a caller request. */
  trustedKlingV45Final?: import('@/server/kling-v45/source').KlingFinalReservation;
  trustedFluxDraftCache?: {url:string;fingerprint:string;sourceJobId?:string;sourceOutputId?:string};
  operation?: import('@/lib/video-operation').VideoOperation;
  /** Set by the server after admission to the private Wan purchase pilot. */
  reviewedWanPilot?: true;
  /** Internal execution policy; MCP returns after queue acceptance. */
  submissionMode?: 'enqueue';
  engineId: string;
  prompt: string;
  durationSec?: number;
  durationOption?: number | string | null;
  numFrames?: number | null;
  aspectRatio?: string;
  resolution?: string;
  fps?: number;
  mode?: string;
  audio?: boolean;
  apiKey?: string;
  idempotencyKey?: string;
  imageUrl?: string;
  videoUrl?: string;
  audioUrl?: string;
  referenceImages?: string[];
  inputs?: GenerateAttachment[];
  soraRequest?: SoraRequest;
  jobId?: string;
  localKey?: string | null;
  loop?: boolean;
  cfgScale?: number | null;
  multiPrompt?: Array<{ prompt: string; duration: number }>;
  shotType?: 'customize' | 'intelligent';
  seed?: number;
  cameraFixed?: boolean;
  safetyChecker?: boolean;
  voiceIds?: string[];
  elements?: MaxVideoProviderElement[];
  endImageUrl?: string;
  extraInputValues?: Record<string, unknown>;
};

export type GenerateResult = {
  provider: ResultProviderMode;
  thumbUrl: string;
  videoUrl?: string;
  video?: VideoAsset;
  providerJobId?: string;
  status?: 'queued' | 'running' | 'completed' | 'failed';
  progress?: number;
};

export type GenerateHooks = {
  onRequestId?: (requestId: string, nativeDraftSubmission?: NativeFluxDraftSubmission, falQueueReceipt?: FalQueueReceipt) => void | Promise<void>;
  onQueueUpdate?: (status: QueueStatus) => void | Promise<void>;
};
