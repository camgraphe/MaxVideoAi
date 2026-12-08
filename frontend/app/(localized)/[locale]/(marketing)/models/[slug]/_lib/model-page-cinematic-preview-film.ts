import { createHash } from 'node:crypto';
import type { ModelCinematicExamplesContent } from './model-page-cinematic-content';

type PreviewFilmCopy = NonNullable<ModelCinematicExamplesContent['previewFilm']>;

const softCapture = {
  id: 'soft-capture',
  modelSlug: 'happywan',
  mediaPath: '/api/preview-media/happywan/soft-capture',
  promptSha256: '96d80940270efa5ccd15fdabd46d1460a16a947a0cd1af3f9e65bbc29cf421d9',
  settingsLabel: 'HappyWan · 45 s · 720p · 16:9',
};

/** The review film is scoped to the protected Preview and has no public asset identity. */
export function getCinematicPreviewFilm(modelSlug: string, copy: PreviewFilmCopy | undefined) {
  if (
    process.env.VERCEL_ENV !== 'preview' ||
    process.env.MAXVIDEOAI_HAPPYWAN_SOFT_CAPTURE_PREVIEW !== '1' ||
    modelSlug !== softCapture.modelSlug ||
    copy?.id !== softCapture.id
  ) return undefined;

  const prompt = process.env.MAXVIDEOAI_HAPPYWAN_SOFT_CAPTURE_PREVIEW_PROMPT;
  const verifiedPrompt = prompt && createHash('sha256').update(prompt).digest('hex') === softCapture.promptSha256
    ? prompt
    : undefined;

  return {
    ...copy,
    video: `${softCapture.mediaPath}/video`,
    poster: `${softCapture.mediaPath}/poster`,
    metadata: `${softCapture.settingsLabel} · ${copy.dialogueLabel}`,
    prompt: verifiedPrompt,
  };
}
