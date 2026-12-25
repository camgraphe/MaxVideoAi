import type { Decisions } from './tool-decisions';

export const decisionsEn: Decisions = {
  angle: {
    question: 'Can I change the camera angle of an existing video?',
    answer: 'MaxVideoAI Angle creates a new still from one image. To plan a reverse shot, start with a frame from your video. Generate the new viewpoint, then use it as the first frame of a separate video.',
    cases: [
      ['Dialogue', 'Keep the speaker’s eyeline on the same side of the frame. Check where the other actor stands in the reverse shot.'],
      ['Product shot', 'Turn a front view to 45° to reveal depth. Compare the new side with a real product photo before publishing.'],
      ['Hidden details', 'The model invents surfaces the source image cannot show. Check ears, handles, lettering and reflections.'],
    ],
    related: 'Plan both angles in a storyboard',
  },
  'character-builder': {
    question: 'How do I keep the same character across shots?',
    answer: 'Save a clean portrait in Character Studio. Reuse it for close-ups and build a character sheet for changes in viewpoint or wardrobe. A reference guides the result, so check the face again in every shot.',
    cases: [
      ['Close-up', 'Use a portrait with even lighting. Compare the eyes, the hairline and one distinctive feature.'],
      ['Wide shot', 'Use a multi-view sheet to show the full silhouette and costume. Keep logos and small accessories simple.'],
      ['A different actor', 'In Recast, pair the portrait with a performance video. Check the first turn and the first moment a hand crosses the face.'],
    ],
    related: 'Compare the two Recast methods',
  },
  'background-removal': {
    question: 'How do I remove a video background and keep it transparent?',
    answer: 'In MaxVideoAI Video Background Remover, choose a transparent background and export WebM VP9 with alpha. Test it over a bright color in your editor. Players that ignore alpha may show black or the original background. Choose a solid color if the original scene must stay hidden.',
    cases: [
      ['Website overlay', 'Choose transparent WebM. Test the actual browser and page background, especially around hair and fast motion.'],
      ['MP4 or MOV delivery', 'Choose a solid color your subject does not wear. Key that color out in your editor if you need transparency.'],
      ['A different location', 'For a new room or landscape, use a video background changer. A generated scene can also change the subject.'],
    ],
    related: 'Compare an original take with a new setting',
  },
  upscale: {
    question: 'Can I upscale a 1080p video to 4K?',
    answer: 'Yes. For a 1920 × 1080 video in MaxVideoAI, select 2× to reach 3840 × 2160. The factor multiplies both dimensions. A 2× enlargement produces four times as many pixels per frame.',
    cases: [
      ['Vertical video', 'A 1080 × 1920 source at 2× becomes 2160 × 3840. Resolution targets use the shorter side.'],
      ['Small source', 'A 640 × 360 clip reaches 2560 × 1440 at 4×. The Detail method cannot take that source straight to 2160p.'],
      ['Soft or noisy footage', 'Inspect a paused frame at full size. If edges smear or grain flickers, compare a cleaned excerpt before enlarging the whole clip.'],
    ],
    related: 'Identify blur, grain or compression artifacts',
  },
  'video-restoration': {
    question: 'Which video repair should I try first?',
    answer: 'Pause on a moving subject and compare it with a still part of the frame. In MaxVideoAI, the right repair depends on whether the defect comes from focus, movement, compression or noise.',
    cases: [
      ['Only moving edges smear', 'Try motion deblur. If the background is sharp and a stationary face stays soft, check focus instead.'],
      ['Dark areas crawl', 'Use denoising for random grain. Large squares around edges point to compression artifacts. Try Restore video.'],
      ['Clear frames, jerky playback', 'Try a higher frame rate with Smooth motion. Inspect crossings and cuts for extra outlines. The clip keeps its original speed.'],
    ],
    related: 'Check a shot for missed focus',
  },
  'motion-transfer': {
    question: 'How do I copy movement from a video to a character?',
    answer: 'In MaxVideoAI Motion Transfer, pair one character image with a video showing the full movement. Choose Follow the performance to guide the pose and timing. For a new actor in the existing shot, start with Recast.',
    cases: [
      ['A dance step', 'Choose a take with the feet in view and enough room around the hands. Use a character image with similar proportions.'],
      ['A 7.5-second move', 'Follow the performance generates 8 seconds, then keeps 7.5. Your quote covers the generated duration. Check the last beat against the source.'],
      ['A line of dialogue', 'A pose reference alone does not control lip timing. Record the line separately if the mouth needs to follow exact words.'],
    ],
    related: 'See when to use Recast',
  },
  'product-photo-editor': {
    question: 'How can I put a product photo on a new background?',
    answer: 'Start with a clear product photo in MaxVideoAI. Describe the setting, the light direction and the features that must stay visible. Add a second image if you have a specific background in mind.',
    cases: [
      ['Example direction', '“Place the red bag on a wet train platform. Light it from the left. Keep the silver clasp, strap and stitching visible.”'],
      ['Small print', 'Choose Fine detail and compare the lettering at full size. Keep an original label file for anything that must be exact.'],
      ['Shadows', 'Check that the shadow touches the base of the product and falls away from the light. Look for an extra strap or handle.'],
    ],
    related: 'Change the setting of a product video',
  },
  'product-video-editor': {
    question: 'Can I relight a product video without changing the camera move?',
    answer: 'Choose Retouch the take in MaxVideoAI Product Video Editor. It uses the original framing and duration. Describe the new light, then check whether the motion and product still match throughout the clip.',
    cases: [
      ['Source shot', 'Use one continuous 2–45 second passage at 24–60 fps. Cut before the next angle. Keep the uploaded file within 100 MB.'],
      ['Example direction', '“Keep the camera tracking the bag. Replace the overhead light with cool window light. Keep the clasp silver and the leather red.”'],
      ['Final check', 'Compare the first and last frames, then scrub through reflections and hand contact. Check labels frame by frame.'],
    ],
    related: 'Need a cutout? Remove the background',
  },
  'lip-sync': {
    question: 'Can I lip sync a photo or an existing video to my own audio?',
    answer: 'Yes. MaxVideoAI Lip Sync accepts a portrait or a face video and a voice recording. Start with a clear view of one mouth. Check the first consonant, the pauses and the final word against your audio.',
    cases: [
      ['Photo', 'Choose a portrait with visible lips. Use Short take for 2–15 seconds or Long take for a line up to 45 seconds.'],
      ['Video', 'For Long take, select equally long video and audio passages. A 12-second line needs a 12-second shot at 24–60 fps.'],
      ['Voice', 'Use MP3 or WAV up to 15 MB. Trim the lead-in to keep the first word on cue and use a voice you have permission to reproduce.'],
    ],
    related: 'Add timed captions to the finished clip',
  },
  subtitles: {
    question: 'Should I export SRT, WebVTT or an MP4 with subtitles?',
    answer: 'MaxVideoAI Subtitles can export an editable subtitle file or render the text into a video. Choose SRT or WebVTT if viewers need to turn captions off. Choose MP4 if everyone should see the same layout.',
    cases: [
      ['SRT', 'Choose an SRT file to revise the words or timing in a compatible editor. Keep the editable file with the master video.'],
      ['WebVTT', 'Choose a .vtt file for a web player that supports caption tracks. Check the first and last cues after upload.'],
      ['Captioned MP4', 'Use a video source to render the selected style into the picture. With audio alone, export a text track.'],
    ],
    related: 'Match a face to a new recording',
  },
  'video-focus-fix': {
    question: 'Can AI unblur a video if the camera missed focus?',
    answer: 'MaxVideoAI can sharpen a slightly out-of-focus face in a photo or video. It can also invent detail. If the source never captured a letter or a facial feature clearly, you cannot verify it from the sharpened result.',
    cases: [
      ['Soft while still', 'Pause before the subject moves. Try Normal first. Compare Strong if the eyes stay soft and watch for outlines around the lashes.'],
      ['Sharp until a turn', 'If the face only streaks during movement, use motion deblur. Compare a moving edge with a still object in the same frame.'],
      ['Before delivery', 'Play the corrected passage at normal speed. Check that the skin texture stays consistent and the sound still lines up.'],
    ],
    related: 'Compare motion deblur and other video repairs',
  },
};
