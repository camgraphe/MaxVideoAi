import { referenceRightsResponse } from '@/server/reference-rights';
import { usesReferenceMedia } from '@/lib/reference-rights';
import { requireCurrentWebPricingPolicy } from '@/server/pricing/web-pricing-policy';
import { CUSTOMER_TARIFF_REVISION_HEADER } from '@/lib/customer-tariff-revision';
export const runtime = 'nodejs';
export const maxDuration = 800;

import { NextRequest, NextResponse } from 'next/server';
import type { ImageGenerationRequest, ImageGenerationResponse } from '@/types/image-generation';
import { isLumaAgentsImageEngineId } from '@/lib/luma-agents';
import { isStoryboardBillingSource } from '@/lib/storyboard-pricing';
import { getRouteAuthContext } from '@/lib/supabase-ssr';
import { executeImageGeneration, ImageGenerationExecutionError } from '@/server/images/execute-image-generation';
import { RESTRICTED_ACCOUNT_MESSAGE, getActiveAccountRestriction } from '@/server/fraud-cleanup';
import { requireAdmin } from '@/server/admin';

function respondError(
  mode: ImageGenerationRequest['mode'],
  code: string,
  message: string,
  status: number,
  detail?: unknown,
  extras?: Partial<ImageGenerationResponse>
) {
  const payload: ImageGenerationResponse = {
    ok: false,
    mode,
    images: [],
    ...extras,
    error: {
      code,
      message,
      detail,
    },
  };
  return NextResponse.json(payload, { status });
}

export async function POST(req: NextRequest) {
  let body: Partial<ImageGenerationRequest> | null = null;
  try {
    body = (await req.json()) as Partial<ImageGenerationRequest>;
  } catch {
    return respondError('t2i', 'invalid_payload', 'Payload must be valid JSON.', 400);
  }

  const { userId } = await getRouteAuthContext(req);
  if (!userId) {
    return respondError('t2i', 'auth_required', 'Authentication required.', 401);
  }
  if (usesReferenceMedia(body)) {
    const required = await referenceRightsResponse(req, userId);
    if (required) return required;
  }
  const pricingPolicyError = requireCurrentWebPricingPolicy(req, 'image');
  if (pricingPolicyError) return pricingPolicyError;
  const restriction = await getActiveAccountRestriction(userId);
  if (restriction) {
    return respondError('t2i', 'account_restricted', RESTRICTED_ACCOUNT_MESSAGE, 403);
  }

  try {
    const jobSurface = isStoryboardBillingSource(body?.source) ? 'storyboard' : 'image';
    let isAdminForDirectProvider = false;
    if (typeof body?.engineId === 'string' && isLumaAgentsImageEngineId(body.engineId)) {
      try {
        await requireAdmin(req);
        isAdminForDirectProvider = true;
      } catch {
        isAdminForDirectProvider = false;
      }
    }
    const result = await executeImageGeneration({
      userId,
      body,
      walletReservation: 'reserve',
      queueSignal: req.signal,
      jobSurface,
      isAdminForDirectProvider,
      customerTariffRevision: req.headers.get(CUSTOMER_TARIFF_REVISION_HEADER),
    });
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof ImageGenerationExecutionError) {
      return respondError(error.mode, error.code, error.message, error.status, error.detail, error.extras);
    }
    console.error('[images] unexpected generation error', error);
    return respondError('t2i', 'image_generation_failed', 'Image generation failed.', 500);
  }
}
