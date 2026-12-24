import type { UpscaleToolEngineDefinition } from '@/types/tools-upscale';

export class UpscaleToolError extends Error {
  status: number;
  code: string;
  detail?: unknown;

  constructor(message: string, options?: { status?: number; code?: string; detail?: unknown }) {
    super(message);
    this.name = 'UpscaleToolError';
    this.status = options?.status ?? 500;
    this.code = options?.code ?? 'upscale_tool_error';
    this.detail = options?.detail;
  }
}

/** Call only after a previously accepted request has had a chance to return its stored receipt. */
export function requireActiveUpscale(engine: UpscaleToolEngineDefinition, requestedId?: string) {
  if (engine.retired || (requestedId !== undefined && engine.id !== requestedId)) {
    throw new UpscaleToolError('Choose an available upscale method and request a new price.', {
      status: engine.retired ? 410 : 400, code: engine.retired ? 'engine_retired' : 'invalid_engine',
    });
  }
}
