export const VIDEO_IMAGE_CLARIFICATION =
  'Ask once before preparation if context leaves a frame or image trade-off undecided.';

export const VIDEO_FRAME_IMAGE_GUIDANCE =
  'This image-to-video setup needs a frame image. Reuse an image already imported for this request in the intended frame role supported by the model. '
  + 'If the image is missing, ask for it and import it. Validate the original model selection and settings with that image before showing a price.';

export function isImageToVideoWithoutReferences(request: {
  surface: string;
  mode: string;
  references: readonly unknown[];
}): boolean {
  return request.surface === 'video'
    && (request.mode === 'i2v' || request.mode === 'i2v_standard')
    && request.references.length === 0;
}

/** Assistant default for a new clip. The selected model still owns roles, combinations and limits. */
export const VIDEO_IMAGE_ROLE_GUIDE =
  'For a video, use images as visual references for one shot by default (ref2v/reference where supported). '
  + 'Use one first_frame when asked to animate that photo or start on it. Use last_frame for an explicitly requested ending if supported. '
  + 'For a start/end transition, use the supported frame mode. Keep extra guides separate unless the user needs both '
  + 'and the model accepts the full set. Check its reference limit. ' + VIDEO_IMAGE_CLARIFICATION;

export function isVisualGuideSelection(
  mode: string | null | undefined,
  roles: readonly string[],
  settingNames: readonly string[],
): boolean {
  if (mode != null && mode !== 'i2v') return false;
  if (settingNames.some(key => ['keyframeIndexes', 'middleFrameTime', 'referenceOrder', 'multiPrompt'].includes(key))) return false;
  return (roles.length > 0 && roles.every(role => role === 'reference'))
    || (roles.length > 1 && roles.every(role => role === 'first_frame'));
}
