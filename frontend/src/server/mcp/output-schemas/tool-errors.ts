import * as z from 'zod/v4';
import { AGENT_API_ERROR_CODES } from '@/server/agent-api/errors';
import type { McpDistributionProfile } from '@/server/mcp/distribution-profile';

const toolFailure = z.object({
  ok: z.literal(false),
  error: z.object({
    code: z.enum(AGENT_API_ERROR_CODES), message: z.string(), retryable: z.boolean(),
    nextAction: z.record(z.string(), z.unknown()).nullable(),
    correlationId: z.string().optional(),
  }).passthrough(),
}).passthrough();
const failureJson = z.toJSONSchema(toolFailure);
// prepare_generation's published directory contract predates the dedicated rights code.
const error = toolFailure.shape.error;
const publishedPrepareFailureJson = z.toJSONSchema(toolFailure.extend({
  error: error.extend({ code: error.shape.code.exclude(['REFERENCE_RIGHTS_REQUIRED']) }),
}));
const projected = new WeakMap<z.ZodObject, z.ZodObject>();
const objectSchema = (schema: z.core.JSONSchema._JSONSchema): z.core.JSONSchema.JSONSchema =>
  typeof schema === 'boolean' ? (schema ? {} : { not: {} }) : schema;

// Keep strict SDK success parsing while advertising both possible wire responses.
function withFailureSchema<T extends z.ZodObject>(success: T, failure: typeof failureJson): T {
  const successJson = z.toJSONSchema(success);
  const properties = { ...successJson.properties };
  for (const [name, failureProperty] of Object.entries(failure.properties ?? {})) {
    const successProperty = properties[name];
    // Root properties apply alongside anyOf. A failure's `ok: false` must not
    // override a successful confirmation's `ok: true` before branch validation.
    properties[name] = successProperty !== undefined
      ? { anyOf: [objectSchema(successProperty), objectSchema(failureProperty)] }
      : failureProperty;
  }
  return success.meta({
    properties,
    required: [],
    additionalProperties: true,
    anyOf: [successJson, failure],
  });
}

export function withPublishedPrepareErrors<T extends z.ZodObject>(success: T): T {
  return withFailureSchema(success, publishedPrepareFailureJson);
}

export function withToolErrorOutput<T extends z.ZodObject>(
  success: T,
  profile: McpDistributionProfile = 'openai-directory',
): T {
  if (profile !== 'openai-directory') return success;
  const cached = projected.get(success);
  if (cached) return cached as T;
  const result = withFailureSchema(success, failureJson);
  projected.set(success, result);
  return result;
}
