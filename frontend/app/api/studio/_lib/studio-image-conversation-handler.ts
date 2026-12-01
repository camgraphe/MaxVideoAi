import { referenceRightsResponse } from '@/server/reference-rights';
import { usesReferenceMedia } from '@/lib/reference-rights';
import {createStudioTaskConversationAdapter} from '@/server/studio/tasks/conversation-adapter';
import {studioTasksEnabled} from '@/server/studio/tasks/policy';
import {scheduleStudioWorker} from '@/server/studio/worker-host';
import type { NextRequest } from "next/server";
import { ZodError } from "zod";
import {
  resolveStudioApiAccess,
  type StudioAccessDecision,
} from "@/server/studio/access";
import { createImageConversationService } from "@/server/studio/image-conversation-service";
import { AgentApiError } from "@/server/agent-api/errors";
import {
  LIVE_PRICING_POLICY_REVISION,
  PRICING_POLICY_HEADER,
} from "@/lib/membership-policy";
import { isStudioSameOriginRequest, studioJson } from "./studio-route-utils";

export async function readStudioConversationBody(req: NextRequest) {
  if (!req.body) throw new Error("INVALID_BODY");
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const item = await reader.read();
      if (item.done) break;
      size += item.value.byteLength;
      if (size > 96000) {
        await reader.cancel();
        throw new Error("BODY_TOO_LARGE");
      }
      chunks.push(item.value);
    }
  } finally {
    reader.releaseLock();
  }
  const text=Buffer.concat(chunks).toString("utf8");
  if(size>24000){
    let parsed:unknown;
    try{parsed=JSON.parse(text);}catch{throw new Error('BODY_TOO_LARGE');}
    if(!parsed||typeof parsed!=='object'||!('shotPlanRevision' in parsed))throw new Error('BODY_TOO_LARGE');
    return parsed;
  }
  return JSON.parse(text) as unknown;
}
export async function handleStudioImageConversation(
  req: NextRequest,
  projectId: string,
  action: "read" | "submit" | "confirm",
  overrides: {
    enabled?: boolean;
    tasksEnabled?:boolean;
    taskAdapterFactory?:typeof createStudioTaskConversationAdapter;
    scheduleWorker?:typeof scheduleStudioWorker;
    checkRights?: typeof referenceRightsResponse;
    resolveAccess?: (req: NextRequest) => Promise<StudioAccessDecision>;
    serviceFactory?: typeof createImageConversationService;
  } = {},
) {
  const access = await (overrides.resolveAccess ?? resolveStudioApiAccess)(req);
  if (!access.ok)
    return studioJson(
      { ok: false, error: access.error },
      { status: access.status },
    );
  const enabled =
    overrides.enabled ??
    process.env.STUDIO_IMAGE_CONVERSATION_ENABLED === "true";
  if (!enabled)
    return studioJson(
      { ok: false, error: "STUDIO_IMAGE_PILOT_UNAVAILABLE" },
      { status: 404 },
    );
  if (!projectId || projectId.length > 128 || projectId !== projectId.trim())
    return studioJson({ ok: false, error: "INVALID_PROJECT" }, { status: 400 });
  if (
    action !== "read" &&
    !isStudioSameOriginRequest(req)
  ) {
    return studioJson(
      { ok: false, error: "SAME_ORIGIN_REQUIRED" },
      { status: 403 },
    );
  }
  if (
    action === "confirm" &&
    req.headers.get(PRICING_POLICY_HEADER) !== LIVE_PRICING_POLICY_REVISION
  ) {
    return studioJson(
      {
        ok: false,
        error: "PRICING_REFRESH_REQUIRED",
        message: "Refresh and review this quote before confirming.",
      },
      { status: 409 },
    );
  }
  try {
    const actor = {
      authMethod: "studio-session" as const,
      userId: access.userId,
      projectId,
      clientId: null,
    };
    const service = (
      overrides.serviceFactory ?? createImageConversationService
    )(actor, { enabled, ...(process.env.STUDIO_CONVERSATION_ACTIONS_ENABLED === "true" ? {actionsEnabled: true,
      mediaEnabled: process.env.STUDIO_CONVERSATION_MEDIA_ENABLED === 'true',editingEnabled: process.env.STUDIO_CONVERSATION_EDITING_ENABLED === 'true',exportsEnabled: process.env.STUDIO_CONVERSATION_EXPORTS_ENABLED === 'true',requestOrigin: req.nextUrl.origin} : {}) });
    const adapter=(overrides.taskAdapterFactory??createStudioTaskConversationAdapter)(actor,service,overrides.tasksEnabled??studioTasksEnabled());
    const body = action === 'read' ? null : await readStudioConversationBody(req);
    if (action === 'submit' && usesReferenceMedia(body)) {
      const required = await (overrides.checkRights ?? referenceRightsResponse)(req, actor.userId);
      if (required) return required;
    }
    const result =
      action === "read"
        ? await adapter.read()
        : action === "submit"
          ? await ((overrides.tasksEnabled??studioTasksEnabled())?adapter:service).submit(body)
          : await service.confirm(body);
    if(action==='submit'&&result&&'task' in result&&result.task?.state==='queued')
      (overrides.scheduleWorker??scheduleStudioWorker)('task',{userId:actor.userId,projectId,requestId:result.task.requestId});
    return studioJson({ ok: true, result });
  } catch (error) {
    if (
      error instanceof ZodError ||
      error instanceof SyntaxError ||
      (error instanceof Error && error.message === "INVALID_BODY")
    )
      return studioJson(
        { ok: false, error: "INVALID_REQUEST" },
        { status: 400 },
      );
    if (error instanceof Error && error.message === "BODY_TOO_LARGE")
      return studioJson(
        { ok: false, error: "BODY_TOO_LARGE" },
        { status: 413 },
      );
    if (error instanceof AgentApiError) {
      const status =
        error.code === "QUOTE_EXPIRED"
          ? 409
          : error.code === "INSUFFICIENT_FUNDS" || error.code === "SPENDING_LIMIT_EXCEEDED"
            ? 402
            : error.code === "RATE_LIMITED"
              ? 429
              : error.code === "ENGINE_UNAVAILABLE" ||
                  error.code === "INTERNAL_ERROR"
                ? 503
                : 400;
      return studioJson(
        {
          ok: false,
          error: error.code,
          message: error.message,
          retryable: error.retryable,
          nextAction: error.nextAction,
        },
        { status },
      );
    }
    return studioJson(
      {
        ok: false,
        error: "STUDIO_IMAGE_UNAVAILABLE",
        message:
          "Studio could not recover this message. Retry without changing its request.",
      },
      { status: 503 },
    );
  }
}
