import type { AudioPipelineRole, AudioProviderAttemptFailure } from './types';

export class AudioProviderError extends Error {
  role: AudioPipelineRole;
  failures: AudioProviderAttemptFailure[];

  constructor(role: AudioPipelineRole, failures: AudioProviderAttemptFailure[], readonly outcomeUnknown = false) {
    super(`All providers failed for role "${role}".`);
    this.name = 'AudioProviderError';
    this.role = role;
    this.failures = failures;
  }
}

export class AudioProviderOutcomeUnknownError extends Error {
  constructor(message = 'Audio provider outcome requires reconciliation.') {
    super(message);
    this.name = 'AudioProviderOutcomeUnknownError';
  }
}
