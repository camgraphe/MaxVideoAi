import assert from 'node:assert/strict';
import test from 'node:test';
import * as guidance from '../frontend/lib/generation-failure-messages';
import { getVideoFailureCodeFromSettingsSnapshot } from '../frontend/lib/video-failure-codes';
import { localizeSeedanceRefundDescription } from '../frontend/lib/seedance-failure-messages';
import { getBytePlusTaskFailureCode, getBytePlusUserSafeTaskFailureMessage } from '../frontend/src/server/video-providers/byteplus-modelark-response';
import { toUserFacingFailureMessage, toUserFacingRefundReason } from '../frontend/server/user-facing-failure-messages';
import { getWorkspaceGenerationFailureMessage } from '../frontend/app/(core)/(workspace)/app/_lib/workspace-failure-messages';

const outputAudioCode = 'seedance_output_audio_blocked';
const historicalAudioFailure = {
  providerFailure: {
    provider: 'byteplus_modelark',
    providerErrorCode: 'OutputAudioSensitiveContentDetected',
    failureCode: 'seedance_reference_media_blocked',
  },
};
const copyrightMessage = 'Seedance stopped this render after it started because its output checks detected possible copyright-restricted content. Change recognizable characters, brands, logos, franchise references, or source media before trying again.';
const workspaceCopy = { messages: { seedanceCopyrightBlocked: 'Copyright blocked', seedanceCopyrightBlockedRefunded: 'Copyright blocked and refunded' } };

test('output audio refusals take priority over generic reference policy diagnostics', () => {
  const raw = 'The generated audio was rejected by the content policy. Request id: private';
  assert.equal(getBytePlusTaskFailureCode(raw, 'OutputAudioSensitiveContentDetected'), outputAudioCode);
  const message = getBytePlusUserSafeTaskFailureMessage(raw, 'OutputAudioSensitiveContentDetected');
  assert.match(message, /generated audio.*blocked/i);
  assert.doesNotMatch(message, /reference media|private|request id/i);
  assert.match(toUserFacingFailureMessage(message), /generated audio.*blocked/i);
  assert.match(toUserFacingRefundReason(message), /generated audio.*blocked/i);
});

test('historical incorrect reference codes yield to the precise output audio evidence', () => {
  assert.equal(getVideoFailureCodeFromSettingsSnapshot(historicalAudioFailure), outputAudioCode);
  assert.equal(getVideoFailureCodeFromSettingsSnapshot({ providerFailure: {
    provider: 'unknown', providerErrorCode: 'OutputAudioSensitiveContentDetected', failureCode: 'seedance_reference_media_blocked',
  } }), 'seedance_reference_media_blocked');
});

test('Wan output image refusals do not expose the internal Green net checker', () => {
  const raw = 'Green net check rejected image (output)';
  assert.match(toUserFacingFailureMessage(raw), /generated image.*blocked/i);
  assert.match(toUserFacingRefundReason(raw), /generated image.*blocked/i);
  assert.doesNotMatch(toUserFacingFailureMessage(raw), /green net|reference|provider/i);
});

for (const [locale, audio, image, copyright, wallet] of [
  ['en', /generated audio/i, /generated image/i, /copyright/i, /returned to your wallet/i],
  ['fr', /audio généré/i, /image générée/i, /droits d’auteur/i, /recrédit/i],
  ['es', /audio generado/i, /imagen generada/i, /derechos de autor/i, /devuelto/i],
] as const) {
  test(`output guidance and receipt reasons identify the rejected output in ${locale}`, () => {
    for (const [failureCode, message, expected] of [
      [outputAudioCode, 'Seedance blocked reference media during its safety checks.', audio],
      [undefined, 'Green net check rejected image (output)', image],
      ['seedance_output_copyright_restricted', copyrightMessage, copyright],
    ] as const) {
      const known = guidance.getKnownGenerationFailureMessage({ failureCode, message, locale });
      assert.match(known ?? '', expected);
      assert.doesNotMatch(known ?? '', /Green net|provider|request_id/);
      if (failureCode !== 'seedance_output_copyright_restricted') {
        for (const paymentStatus of ['paid_wallet', 'refunded', 'included_mcp_trial', 'refunded_wallet']) {
          const web = getWorkspaceGenerationFailureMessage({ failureCode, message, paymentStatus }, workspaceCopy, { locale });
          assert.match(web ?? '', expected);
          assert.equal(wallet.test(web ?? ''), paymentStatus === 'refunded_wallet');
        }
      }
    }
    for (const [reason, expected] of [
      ['Generated audio was blocked by safety checks.', audio],
      ['Output was blocked for possible copyright-restricted content.', copyright],
    ] as const) {
      assert.match(localizeSeedanceRefundDescription(`Refund Seedance 2.5 - 10s - ${reason}`, locale) ?? '', expected);
    }
    assert.match(guidance.localizeGenerationRefundDescription('Refund Wan 3 Prime - 5s - Green net check rejected image (output)', locale) ?? '', image);
    assert.match(guidance.localizeGenerationRefundDescription('Refund Seedance 2.0 Fast - 5s - Reference media was blocked by Seedance safety checks.', locale, outputAudioCode) ?? '', audio);
  });

  test(`receipt API projection retains specific output guidance when displayed in ${locale}`, () => {
    for (const [model, reason, failureCode, expected] of [
      ['Wan 3 Prime', 'Green net check rejected image (output)', undefined, image],
      ['Wan 3 Prime', 'Generated image was blocked by safety checks.', undefined, image],
      ['Seedance 2.0 Fast', 'Generated audio was blocked by safety checks.', undefined, audio],
      ['Seedance 2.0 Fast', 'Reference media was blocked by Seedance safety checks.', outputAudioCode, audio],
      ['Seedance 2.5', 'Output was blocked for possible copyright-restricted content.', undefined, copyright],
    ] as const) {
      const apiDescription = guidance.localizeGenerationRefundDescription(`Refund ${model} - 5s - ${reason}`, 'en', failureCode);
      assert.match(apiDescription ?? '', locale === 'en' ? expected : /generated image|generated audio|copyright/i);
      const displayedDescription = guidance.localizeGenerationRefundDescription(apiDescription, locale);
      assert.match(displayedDescription ?? '', expected);
      assert.doesNotMatch(displayedDescription ?? '', /Green net|reference images, video, or audio/i);
    }
  });
}

test('bare Kling 422 remains an unknown failure rather than an invented content refusal', () => {
  assert.equal(guidance.getKnownGenerationFailureMessage({ message: 'Unexpected status code: 422', locale: 'fr' }), null);
  assert.doesNotMatch(toUserFacingFailureMessage('Unexpected status code: 422'), /safety|copyright|audio|reference/i);
});

for (const [locale, prompt, reference, wallet] of [
  ['en', /prompt was blocked/i, /reference image was blocked/i, /returned to your wallet/i],
  ['fr', /prompt a été bloqué/i, /image de référence a été bloquée/i, /recrédit/i],
  ['es', /prompt ha sido bloqueado/i, /imagen de referencia ha sido bloqueada/i, /devuelto/i],
] as const) {
  test(`Wan input moderation reaches the job, wallet receipt and workspace in ${locale}`, () => {
    for (const [failureCode, target] of [['prompt_blocked', prompt], ['reference_image_blocked', reference]] as const) {
      const message = guidance.getInputFailureMessage({ failureCode });
      assert.ok(message);
      const saved = toUserFacingFailureMessage(message);
      const reason = toUserFacingRefundReason(saved);
      assert.match(guidance.localizeGenerationRefundDescription(`Refund Wan 3 - 30s - ${reason}`, locale) ?? '', target);
      for (const paymentStatus of ['paid_wallet', 'refunded_wallet']) {
        const displayed = getWorkspaceGenerationFailureMessage({ status: 'failed', message: saved, paymentStatus,
          finalPriceCents: 195, currency: 'USD' }, workspaceCopy, { locale }) ?? '';
        assert.match(displayed, target);
        assert.equal(wallet.test(displayed), paymentStatus === 'refunded_wallet');
      }
    }
  });

  test(`reference download errors keep a localized cause on the recorded refund, ${locale}`, () => {
    const reason = guidance.getKnownGenerationFailureMessage({ failureCode: 'reference_download_failed' });
    assert.ok(reason);
    const refund = toUserFacingRefundReason(toUserFacingFailureMessage(reason));
    const shown = guidance.localizeGenerationRefundDescription(`Refund Wan 3 - 30s - ${refund}`, locale);
    const expected = guidance.getKnownGenerationFailureMessage({ failureCode: 'reference_download_failed', locale });
    assert.ok(expected && shown?.includes(expected));
  });

  test(`content-checker refusals retain the recorded input target in ${locale}`, () => {
    const reason = 'The content could not be processed because it contained material flagged by a content checker.';
    for (const [field, target] of [
      ['prompt', prompt],
      ['image_url', reference],
      ['image_urls.0', reference],
      ['reference_image_urls.0', reference],
    ] as const) {
      const message = `${field}: ${reason}`;
      assert.match(guidance.getKnownGenerationFailureMessage({message, locale}) ?? '', target);
      const displayed = getWorkspaceGenerationFailureMessage({message, paymentStatus:'paid_wallet'}, workspaceCopy, {locale}) ?? '';
      assert.match(displayed, target);
      assert.doesNotMatch(displayed, /image_url|content checker|fal\.ai/i);
      assert.doesNotMatch(displayed, wallet);
    }
    for (const message of [reason, `unknown_field: ${reason}`]) {
      const displayed = guidance.getKnownGenerationFailureMessage({message, locale}) ?? '';
      assert.match(displayed, /safety|sécurité|seguridad/i);
      assert.doesNotMatch(displayed, prompt);
      assert.doesNotMatch(displayed, reference);
    }
  });
}

const observedDiagnostics = [
  ['Wan 3 Prime', 'Green net check rejected video (output)', /generated video/i, /vidéo générée/i, /vídeo generado/i],
  ['MiniMax H3 Max', 'Middle frame time must round strictly between the first and last requested frames at 24 fps.', /middle frame/i, /image intermédiaire/i, /fotograma intermedio/i],
  ['Kling O3', 'Invalid reference index 3 for image. Only 2 images provided.', /reference number/i, /son numéro/i, /su número/i],
  ['Veo', 'First and last frames must be different images', /two different images/i, /deux images différentes/i, /dos imágenes distintas/i],
  ['GPT Image', 'input.image_urls: Failed to download the file. Please check if the URL is accessible and try again.', /reference media/i, /fichier de référence/i, /archivo de referencia/i],
  ['SeedVR', 'The video is already at or larger than the target resolution. If you wish to upscale it further, please use a higher target resolution or use factor-based upscale mode.', /higher output resolution/i, /résolution de sortie supérieure/i, /resolución de salida superior/i],
] as const;

for (const [model, raw, en, fr, es] of observedDiagnostics) {
  test(`${model} explains the recorded diagnostic through status, local display and receipt`, () => {
    const saved = toUserFacingFailureMessage(raw);
    assert.match(saved, en);
    const receipt = toUserFacingRefundReason(saved);
    for (const [locale, pattern] of [['en', en], ['fr', fr], ['es', es]] as const) {
      for (const message of [raw, saved]) {
        const shown = getWorkspaceGenerationFailureMessage({ message, status: 'failed', paymentStatus: 'paid_wallet' }, workspaceCopy, { locale });
        assert.match(shown ?? '', pattern);
        assert.doesNotMatch(shown ?? '', /green net|input\.image|recrédit|refund|devuelto/i);
      }
      const historical = guidance.localizeGenerationRefundDescription(`Refund ${model} - 5s - ${raw}`, locale);
      const fresh = guidance.localizeGenerationRefundDescription(`Refund ${model} - 5s - ${receipt}`, locale);
      assert.match(historical ?? '', pattern);
      assert.equal(historical, fresh);
    }
  });
}

test('shared processing messages and old receipt reasons retain their distinct meanings', () => {
  for (const [raw, expected] of [
    ['rate limit exceeded', /file de rendu/], ['provider timed out', /délai de traitement/],
    ['returned no video', /fichier utilisable/], ['Failed to download the generated output video.', /téléchargement/],
    ['unsupported setting', /combinaison/], ['Blocked by copyright restrictions', /droits d’auteur/],
  ] as const) {
    const saved = toUserFacingFailureMessage(raw);
    const receipt = toUserFacingRefundReason(saved);
    assert.match(guidance.getKnownGenerationFailureMessage({ message: saved, locale: 'fr' }) ?? '', expected);
    assert.match(guidance.localizeGenerationRefundDescription(`Refund Kling - 5s - ${receipt}`, 'fr') ?? '', expected);
    assert.doesNotMatch(saved, /Seedance/);
  }
  assert.doesNotMatch(toUserFacingFailureMessage('Unprocessable Entity'), /safety|unsupported|not supported|reference/i);
});

test('a Seedance receipt with only field-level evidence does not infer a recognizable person', () => {
  for (const code of ['reference_image_blocked', 'reference_video_blocked']) {
    const reason = guidance.getInputFailureMessage({ failureCode: code });
    const receipt = guidance.localizeGenerationRefundDescription(`Refund Seedance 2.5 - 5s - ${reason}`, 'fr');
    assert.match(receipt ?? '', /référence a été bloquée/i);
    assert.doesNotMatch(receipt ?? '', /personne|identifiable|droits d’auteur/);
  }
});
