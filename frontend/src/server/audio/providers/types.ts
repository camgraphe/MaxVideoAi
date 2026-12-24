export type AudioPipelineRole = 'soundDesign' | 'music' | 'tts' | 'voiceClone';

export type AudioProviderCandidate = {
  key: string;
  model: string;
  label: string;
};

export type AudioProviderResult = {
  url: string;
  providerKey: string;
  providerLabel: string;
  model: string;
  requestId?: string | null;
  customVoiceId?: string | null;
  timestamps?: unknown[];
};

export type AudioProviderAttemptFailure = {
  providerKey: string;
  model: string;
  message: string;
  rejection?: ReturnType<typeof import('./voice-rejection').voiceRejection>;
};

export type AudioProviderSubscribe = (
  model: string,
  input: Record<string, unknown>,
  signal?: AbortSignal,
) => Promise<{ data: unknown; requestId?: string | null }>;
