import { getEvergreenExampleFamilyCopy } from './family-overview';
import type { CanonicalExampleModelSlug, LocalizedModelDescriptor } from '@/lib/examples/modelLandingTypes';

function seedanceFaq(starter = {
  question: 'Which Seedance model should I start with for examples and prompt testing?',
  answer:
    'Try Seedance 2.5 for native Draft and mixed references. Seedance 2.0 also offers 4K, Fast helps test variations and Mini suits batches.',
}) {
  return [
    {
      question: 'Are all Seedance examples on this page generated with Seedance 2.5?',
      answer:
        'No. The gallery keeps factual labels for Seedance 2.5, Seedance 2.0, Fast, Mini and historical 1.5 Pro renders so you can compare the actual route used. New 1.5 generations are closed.',
    },
    starter,
    {
      question: 'What settings affect Seedance video pricing most?',
      answer:
        'Duration, generated audio and the use of a source video have the greatest impact on the price. Keep those settings aligned when comparing routes.',
    },
  ];
}

export const EN_SEEDANCE_26 = {
  standard: 'Seedance 2.6 supports 720p, 1080p and 4K.',
  flash: 'Seedance 2.6 Flash offers 720p and 1080p.',
  promptPatterns: 'A boxer walks in to a roar. Instead of the opening bell we hear a ping-pong ball. Her grandmother serves. Hide the net until the first bounce.',
  strengthsLimits: 'Create a 4–30 second shot in 16:9 or 9:16 with optional sound. Start from text, animate an image or set both the first and last frames. Mix visual and audio references, edit a shot or extend it. The 2.6 family excludes 480p and Draft.',
  flash25Summary: 'Seedance 2.5 Flash supports 480p and 720p. Standard 2.5 also offers native Draft.',
  flash25Limits: 'Seedance 2.5 Flash accepts up to 10 images, 5 videos and 5 audio references, including audio alone. It exports MP4 or MOV.',
  faq: seedanceFaq({
    question: 'How can I test reaction timing with the 2.6 family?',
    answer: 'Use the same prompt and set 14 seconds, 16:9 and 1080p with sound on. Compare the first bounce, the strike and the boxer’s reaction.',
  }),
};

export const EN_SEEDANCE_FLASH_ADDITION = {
  summary: 'Seedance 2.5 Flash makes 4–30 second clips at 480p or 720p. For 1080p or native Draft-to-final, use standard 2.5.',
  promptPatterns: 'For Flash, give each image, video or audio reference a clear role. Describe the action in order, then the camera and sound. Keep the source clip separate when editing or extending a video.',
  strengthsLimits: 'Flash accepts up to 10 images, 5 videos and 5 audio references, including audio alone. It can export MP4 or MOV. For 1080p or native Draft-to-final, choose standard 2.5. For 4K, use 2.0. Compare the full clips and their current quotes.',
  faq: [{ question: 'How should I compare Seedance 2.5 Flash and standard examples?', answer: 'Keep each clip’s model, prompt and settings together. Flash outputs 480p or 720p for 4–30 second scenes; standard 2.5 also offers 1080p and native Draft-to-final. Reference limits differ. Use the standard-versus-Flash comparison and check a new quote before recreating a scene.' }],
} satisfies Pick<LocalizedModelDescriptor, 'summary' | 'promptPatterns' | 'strengthsLimits' | 'faq'>;

// Applied only after Kling V4 passes the family's publication and media-readiness gates.
export const EN_KLING_V4_ADDITION = {
  summary: 'Kling 4.0 supports 3–30 second scenes at 720p, 1080p or 4K SDR. Set a duration for each shot, supply image or video references, or edit an existing clip.',
  promptPatterns: 'For Kling 4.0, choose a single prompt or describe each shot with its own duration. Give every reference a clear role and direct dialogue, ambience and effects in the prompt. A multi-shot plan does not apply to video editing.',
  strengthsLimits: 'Kling 4.0 generates native audio with every scene. Check how the model uses each reference and review the cuts before reusing a setup.',
  faq: [{ question: 'How should I compare Kling 4.0 with earlier Kling examples?', answer: 'Check each clip’s original model, prompt and settings. For Kling 4.0, match the duration and choose 720p, 1080p or 4K SDR. Review the current quote for the same inputs before generating.' }],
} satisfies Pick<LocalizedModelDescriptor, 'summary' | 'promptPatterns' | 'strengthsLimits' | 'faq'>;

export const EN_KLING_V45_ADDITION = {
  summary: 'Kling 4.5 Preview creates 3–45 seconds of video with sound from text or an opening image. Try the timing in 480p Draft, then finish the take you choose in 1080p.',
  promptPatterns: 'For Kling 4.5 Preview, put the action, cuts and sound in one prompt. Try “A bike courier skids under a closing gate. Cut on the clang to her brother catching the parcel.” Listen for the clang as you compare takes.',
  strengthsLimits: 'Kling 4.5 Preview can use a first and last frame. The first sets the aspect ratio. Finishing applies to every shot in the take. To change the action or timing, generate another take.',
  pricingNotes: 'A public 480p clip shows what Kling 4.5 Preview produced. Only an eligible Draft in your own account can be finished in 1080p. Review it right away and confirm the separate quote before the deadline on your take. Generating directly in 1080p skips the Draft charge.',
  faq: [{ question: 'Can I finish just one shot from a 45-second Kling 4.5 Preview Draft?', answer: 'Finishing applies to all 45 seconds. Generate your shots separately if you want to choose a different take for each one. Check the deadline for the selected Draft, confirm the 1080p price and review the result for details that may have changed.' }],
} satisfies Pick<LocalizedModelDescriptor, 'summary' | 'promptPatterns' | 'strengthsLimits' | 'pricingNotes' | 'faq'>;

export const EN_KLING_V4_FLASH_ADDITION = {
  summary: "Kling 4.0 Flash adds 3–20 second scenes at 720p from text, an opening image or visual references. Its gallery includes native multi-shot sequences with dialogue.",
  promptPatterns: "For Flash, describe each shot and cut within one prompt, with a clear action and a resolved final beat. Direct dialogue and ambience in the same prompt; there are no structured shot-duration fields.",
  strengthsLimits: "On MaxVideoAI, Flash supports 720p generation with native audio. This workflow does not expose Modify, Extend, an end image or an audio switch. Video references guide creation; they do not turn it into a video-editing mode.",
  faq: [{ question: "How do Kling 4.0 and Flash differ?", answer: "Flash generates 3–20 second clips at 720p from text, an opening image or references, with cuts described in the prompt. Kling 4.0 also offers 1080p, up to 30 seconds, an optional end image, structured prompts with per-shot durations and a separate video-editing mode. Keep each example’s original model and settings, and check a fresh quote before generating." }],
} satisfies Pick<LocalizedModelDescriptor, 'summary' | 'promptPatterns' | 'strengthsLimits' | 'faq'>;

export const EN_MODEL_DATA: Partial<Record<CanonicalExampleModelSlug, LocalizedModelDescriptor>> = {
  sora: {
    metaTitle: "Historical Sora examples | MaxVideoAI",
    metaDescription: "These videos were generated with Sora. New Sora generations are closed. Explore Seedance 2.5, MiniMax H3 and Wan 3 for your next video.",
    heroTitle: "Historical Sora examples",
    subtitle: "Sora 2 and Sora 2 Pro are archived. You can still watch the videos and read public prompts, but you can no longer generate new videos with Sora.",
    guideTitle: "Explore the Sora archive",
    intro: "Open a video to see which version of Sora made it. Compare the original prompt and settings, when available, with the movement you see on screen.",
    sectionTitles: ["How to read a Sora prompt", "Alternatives to Sora 2", "Pricing a new version"],
    promptPatterns: "Watch a Sora clip twice, first for the action and then for the camera move. In a prompt like “A cyclist turns left as the camera tracks alongside her,” the turn describes the rider’s path and the tracking shot describes how the camera follows her.",
    strengthsLimits: "Consider Seedance 2.5 for a longer scene with several references, MiniMax H3 for a scene with native audio, or Wan 3 to edit or extend an existing clip. Check which modes each model supports.",
    pricingNotes: "Sora 2 and Sora 2 Pro have no current generation price. Choose an available model, match the duration and resolution of the original where possible, then check the new quote before generating.",
    faq: [
      {
        question: "Can I still generate with Sora?",
        answer: "No. OpenAI announced September 24, 2026 as the API shutdown date. Your existing MaxVideoAI videos stay in your library, where you can watch and download available clips.",
      },
      {
        question: "Sora archives and alternatives",
        answer: "To adapt a Sora prompt for Seedance 2.5, MiniMax H3 or Wan 3, keep the action and framing you like. Adjust the camera instructions to the new model. The same words can produce a different shot.",
      },
    ],
  },
  veo: {
    metaTitle: 'Veo 3.1 Examples, Prompts, Settings & Image-to-Video | MaxVideoAI',
    metaDescription:
      'Browse Veo 3.1 examples, prompts, settings, and image-to-video patterns, then open a video detail page to see its current price estimate for the settings shown on MaxVideoAI.',
    heroTitle: 'Veo 3.1 examples, prompts, settings and image-to-video patterns',
    subtitle: "Veo 3.1 and Gemini Omni Flash 1.1 examples, with prompts, inputs and settings to inspect.",
    intro: "Compare Google video examples from Veo 3.1, Fast and Lite alongside Gemini Omni Flash 1.1. Open a result to inspect its prompt and settings, then adapt the example in your workspace.",
    summary: "Veo and Gemini Omni are distinct Google models grouped in this gallery. Keep the model shown on each example as your reference. Use the linked model pages and comparisons to choose a workflow, then check the current quote before generating.",
    promptPatterns: "Describe the subject, action and camera move first. With an opening image, specify what should move and what should remain. Keep the same brief when comparing models, and change one instruction at a time.",
    strengthsLimits: "Compare motion, framing and subject continuity across the whole clip. Veo and Omni do not share every input or editing option: check the selected model and mode before supplying images, references or a source video. One successful example does not guarantee the same result from a new prompt.",
    pricingNotes: "The example detail page shows the current price estimate for the settings shown. Your next render uses the current quote for its model, inputs, duration and resolution. Reuse the available settings, add your own sources where needed, and review the quote before submitting.",
    faq: [
      {
        question: "Why are Gemini Omni examples shown in this Veo gallery?",
        answer: "This gallery groups Google video examples, including Veo and Gemini Omni. They remain distinct models: inspect the name on the example and use the Omni versus Veo comparison to choose the right workflow.",
      },
      {
        question: "How do I recreate a Veo or Omni example?",
        answer: "Open the example detail page to review its prompt, settings and current price estimate, then use the recreation action. Check the selected model, supply any required source media and review the new quote in the workspace before generating.",
      },
      {
        question: "How should I compare Veo 3.1, Fast, Lite and Omni?",
        answer: "Use the same subject and creative goal, then compare the whole result and the current quote. Keep the input mode explicit; reference and editing controls vary by model, so a preset should not be assumed to transfer unchanged.",
      },
    ],
  },
  luma: {
    metaTitle: 'Luma Ray 3.2 Modify & Reframe Examples | MaxVideoAI',
    metaDescription: "See Luma Ray 3.2 Modify and Reframe video examples. Inspect prompts and settings for editing a source clip, then check the price before creating your own.",
    heroTitle: 'Luma Ray 3.2 video examples',
    subtitle: "Luma Ray 3.2 video edits: change a scene with Modify or adapt its framing with Reframe.",
    intro: "Explore Luma Ray 3.2 Modify and Reframe examples. Open a video to inspect the prompt and settings used to edit it. Ray 2 and Ray 2 Flash examples retain their original model labels.",
    promptPatterns: "For Modify, describe what to preserve from the source video, then the change you want. For Reframe, identify the subject that must remain visible and what should fill the new frame. Use guide images or keyframes only in modes that support them.",
    strengthsLimits: "Judge Ray 3.2 on how well it preserves the source, follows the requested edit and keeps the subject consistent. It does not generate audio in MaxVideoAI. The supported inputs and settings differ from Ray 2 and Ray 2 Flash; check the model shown on each example. Ray 3.2 Extend adds five new seconds forward or backward only from an eligible owned direct Luma generation. Uploaded or copied public videos do not supply that lineage. Creation keyframes and Modify guide frames remain separate and cannot be added to Extend; automatic assembly with the original is not promised.",
    pricingNotes: "The detail page shows the current price estimate of the example. Your new edit has its own quote based on the selected mode and settings. Check that price before generating and test a short clip before committing to a longer edit.",
    faq: [
      {
        question: "How can I reuse a Luma video edit?",
        answer: "Open the example for its prompt and settings, then adapt the instructions to your own source video. Private source files are not included, and a new generation can produce a different result.",
      },
      {
        question: "Does Ray 3.2 generate audio?",
        answer: "No. Ray 3.2 examples are silent video outputs. Add voice, music or sound effects separately.",
      },
      {
        question: "Should I use Modify or Reframe?",
        answer: "Use Modify to change the visual content of a source video. Use Reframe to adapt its framing. Check the model page for the inputs and settings supported by each mode.",
      },
    ],
  },
  wan: {
    ...getEvergreenExampleFamilyCopy('en', 'Wan'),
    sectionTitles: ['How to prompt a Wan video', 'What to check in Wan 3 and Prime results', 'How much would your Wan video cost?'],
    promptPatterns: "Describe one subject, one main action and a camera movement. If the shot has several stages, put them in order and keep the sequence short enough to follow. Change one instruction at a time when testing.",
    strengthsLimits: "Watch the whole clip for changes in the subject, unexpected cuts and motion that does not follow the prompt. Inputs, duration and output options vary across Wan models, so check the selected version and mode.",
    pricingNotes: "The example shows a current price estimate on its detail page. Your model, duration and other settings determine a new quote in the workspace. Review that quote before generating; start with a short test to assess the result.",
    faq: [
      {
        question: "Can I use a Wan example as a starting point?",
        answer: "Yes. Open its prompt and settings, then adapt them in the workspace. Add your own source media when required. Reusing a prompt does not guarantee the same result.",
      },
      {
        question: "Can I adapt a Wan example to a vertical video?",
        answer: "Check that the chosen model and mode support your target format. Adjust the framing so the subject and action fit the vertical composition, then review a test clip.",
      },
      {
        question: "Does changing the duration change the Wan price?",
        answer: "Duration is one of the settings that can change the quote. Select the model and settings you need, then check the price shown before generating.",
      },
    ],
  },
  magi: {
    "heroTitle": "MAGI-2 video examples and prompts",
    "metaTitle": "MAGI-2 video examples and prompts",
    "metaDescription": "Watch MAGI-2 videos with their prompts and settings. Compare a car chase before and after the edit, and inspect the source frames and references.",
    "heroLink": {
      "label": "View MAGI-2 specifications",
      "href": "/models/magi-2"
    },
    "subtitle": "A farewell by the beach, a race against time in the desert and a praying mantis behind the wheel. Open a film to read the prompt and see how the shot was set up.",
    "intro": "In Santa Cruz, listen for the pause between the two lines. In La serre, watch the yellow door come to a stop. Both prompts make room for a final gesture.",
    "promptPatterns": "To adapt La serre, lock the camera and describe a single movement. The gardener slides the door to the left, lets go and stands on the right. Hold the closing frame for the final second.",
    "strengthsLimits": "The Last Second uses one image for the watch and another for the driver. Check the dial and wardrobe at each cut. To control the closing composition, supply the first and last frames.",
    "pricingNotes": "When available, the estimate covers a new render of the same duration. MAGI-2 outputs 4 to 30 seconds in 1080p. Sound is optional and costs the same either way. Check the quote in the app before generating.",
    "coverAlt": "Paper funicular approaching a cliffside station in a handmade set",
    "faq": [
      {
        "question": "Which film starts from text alone?",
        "answer": "Santa Cruz gives Riley 21 seconds to arrive, accept a gift from Ray and say goodbye. The prompt tracks the bag, phone and case across cuts."
      },
      {
        "question": "How can I compare the two cuts of La boutonnière?",
        "answer": "Watch the original with the human driver first. In the Vesper cut, a praying mantis takes his place. The flower market shot was corrected in post-production."
      },
      {
        "question": "Can I reuse the settings of a film?",
        "answer": "Open the film, inspect its sources and use the prompt in the app. Check the attached media and duration before requesting a quote. Each generation will vary."
      }
    ],
    "sectionTitles": [
      "Time the shot",
      "Choose what to reference",
      "Estimate the cost of a render"
    ]
  },
  happywan: {
    metaTitle: 'HappyWan & HappyWan Prime Video Examples and Prompts',
    metaDescription: 'Explore HappyWan and HappyWan Prime video examples. Open a clip for the exact model, prompt, settings and current price estimate.',
    heroTitle: 'HappyWan and HappyWan Prime video examples and prompts',
    subtitle: 'A shared gallery for Alibaba’s two HappyWan variants, with prompts and settings on each video’s detail page.',
    intro: 'Each published example identifies the variant that generated it. Watch the whole clip and check what the prompt asks for at the beginning, through the action and at the end. Use the model pages to explore the controls for your own scene.',
    sectionTitles: ['Briefs for longer scenes', 'Choose Create, Modify or Extend', 'Compare current prices'],
    promptPatterns: 'Give a longer clip an opening, one main action and a closing beat. When your shot uses references, identify the purpose of each image, video or audio clip in the prompt.',
    strengthsLimits: 'Create starts a new clip from text, frames or references. Modify takes a source video for a targeted edit. Extend creates a separate continuation. HappyWan and Prime share these controls and support 2–45 seconds for new clips.',
    pricingNotes: 'Open the video detail for the prompt, recorded settings and current price estimate. To recreate it, select a variant, add your own sources when required and review the new quote in the workspace.',
    faq: [
      { question: 'Does the gallery include both HappyWan variants?', answer: 'HappyWan and HappyWan Prime share this gallery. Each published clip keeps its own model label and settings.' },
      { question: 'Can I adapt a HappyWan example?', answer: 'Open its video detail for the prompt and settings, then recreate the setup in the workspace. Add your own source clip or reference media when required.' },
      { question: 'How do I compare the price of HappyWan and Prime?', answer: 'Select each variant in the workspace with the same mode, resolution, duration and sources. Compare the current quotes before generating.' },
    ],
  },
  'happy-horse': {
    heroTitle: 'Happy Horse 1.1 & 1.0 video examples',
    subtitle: 'Watch Happy Horse 1.1 and 1.0 results. Open a video for its prompt, settings and current price estimate.',
    intro: 'Compare Happy Horse 1.1 and 1.0 examples by watching the complete clip, not just its thumbnail. Each video keeps its original model label. Open one to inspect the prompt, duration and settings used for that result, then check the current quote before making your own.',
    promptPatterns: 'Describe the subject, one visible action and the camera direction. If you start from an image, say what should move while keeping the source composition recognizable. Test a short shot before extending the idea.',
    strengthsLimits: 'Look for stable subjects, readable movement and coherent framing through the final moment. Examples show individual outcomes; they do not establish identical controls or guaranteed results across Happy Horse 1.1 and 1.0. Confirm the selected model and mode before reusing a setup.',
    pricingNotes: 'Open a Happy Horse video to see its settings and any current price estimate. To compare versions, choose the same duration and output settings in the app and check both quotes.',
    faq: [
      { question: 'Are all these videos made with Happy Horse 1.1?', answer: 'No. The gallery also includes Happy Horse 1.0 results. Read the model label on each video before comparing prompts or settings.' },
      { question: 'Can I start from a Happy Horse example?', answer: 'Open the video for its prompt and recorded settings, then adapt them in the workspace. Add your own source image if the chosen mode needs one, and review the new quote before generating.' },
      { question: 'Will the same prompt create the same video?', answer: 'No. An example is a starting point. Review the new result in full, including motion, framing and the ending.' },
    ],
  },
  kling: {
    ...getEvergreenExampleFamilyCopy('en', 'Kling'),
    metaTitle: 'Kling AI Video Examples: Prompts, Motion & Product Shots',
    summary:
      'Kling 3.0 Omni Pro and Standard are the current routes for reference images, storyboard inputs, and source-video V2V. Kling 3 Pro and Standard remain the start-frame image-to-video routes, while Kling 3.0 Omni 4K is the native 4K reference-guided delivery route.',
    promptPatterns: "Decide whether an uploaded image should guide the video as a reference or appear as its first frame. Use @Image1 and @Video1 to identify sources in supported Omni modes. For Kling 3 image-to-video, describe the motion that should develop from the opening image.",
    strengthsLimits: "Kling 3.0 Omni uses references to guide identity, style, storyboard structure or video edits. A reference is not necessarily the opening frame. Kling 3 image-to-video starts from the uploaded image. Check the chosen model and mode before reusing sources. Kling Omni Standard, Pro and 4K distinguish Reference, which guides a new clip with requested duration, from Edit, which inherits source timing and framing. They do not support Extend. These Omni source operations do not transfer to Kling 3 or older Kling versions; Kling 2.5 Turbo and 2.6 Pro support an optional end image in image-to-video.",
    pricingNotes: "To compare Kling prices, keep the duration, aspect ratio, audio and resolution the same where possible. Open a video to see its settings and any current price estimate. Check the quote for your own settings in the app before generating.",
    faq: [
      {
        question: 'How long can Kling AI videos be?',
        answer:
          'Kling 3.0 Omni Standard and Pro support 1080p reference-guided renders up to 15 seconds, including source-video V2V on Standard and Pro. The O3 4K route is for native 4K reference-guided delivery, while Kling 3 remains the start-frame image-to-video route.',
      },
      {
        question: 'How long does Kling AI take to make a video?',
        answer: "Generation time depends on the model, duration, inputs, audio, resolution and current demand. There is no fixed completion time for every clip. A short test helps you assess both the result and the wait for your chosen settings.",
      },
      {
        question: 'Which Kling AI model should I use for prompts and examples?',
        answer:
          'Use Kling 3.0 Omni Standard or Pro when references, storyboard images, or @Video1 should guide the render without becoming the opening frame. Use Kling 3 Standard or Pro when the uploaded image should be the visible start frame.',
      },
      {
        question: 'How should I use Kling AI for image-to-video prompt testing?',
        answer:
          'For O3, describe each reference role with @Image1, @Image2, or @Video1. For Kling 3, start from one clear source image, one motion instruction, and one camera goal because the image is expected to open the clip.',
      },
      {
        question: 'How should I adapt Kling AI prompts for Kling 3 Pro vs Kling 3 Standard?',
        answer: "Keep the same subject, action, camera direction and supported settings when testing Kling 3 Pro against Standard. Compare the complete videos and current quotes. Both use the opening image for image-to-video; reference-guided Omni is a separate choice.",
      },
    ],
  },
  seedance: {
    ...getEvergreenExampleFamilyCopy('en', 'Seedance'),
    summary: "Seedance 2.5 supports 4–30 second videos up to 4K, generated audio, references, editing and extension. Seedance 2.0 remains available for 4K. Use Fast to test variations and Mini to make batches on a budget. Earlier 1.5 Pro videos remain labeled, although new 1.5 generations are closed.",
    promptPatterns:
      'For Seedance 2.5, define one core action, camera direction and reference role before adding scene detail. Keep the same prompt structure when comparing 2.5 with Seedance 2.0, Fast or Mini.',
    strengthsLimits:
      'Seedance 2.5 supports mixed references, editing and extension. Choose 480p, 720p, 1080p or 4K according to the mode. Try native Draft to check the timing before a final render.',
    pricingNotes: "Duration, audio and source files can affect the price. Check the current estimate on the video when available, then review the quote for your own settings in the app.",
    faq: seedanceFaq(),
  },
  ltx: {
    ...getEvergreenExampleFamilyCopy('en', 'LTX'),
    sectionTitles: ['LTX 2.3 and 2.5 prompts', 'Compare Pro and Fast', 'What would your version cost?'],
    summary: "LTX 2.5 Pro and Fast can build a scene around a recorded voice. In audio-to-video mode, use a recording of 2–10 seconds with Pro or 2–20 seconds with Fast. The recording guides the timing. This mode does not clone the speaker’s voice. Earlier LTX 2.3 and LTX 2 examples keep their original settings.",
    promptPatterns: "Name the subject, action, camera move and visual style. Try “A potter lifts a blue bowl into the morning light. The camera slowly moves closer.” To test the camera move, keep the same action and try a fixed shot.",
    strengthsLimits: "Use the same starting image and watch both clips to the end. Does the subject stay consistent as the camera moves? To change the framing of an existing video, standard LTX 2.3 Reframe keeps the original duration up to 60 seconds at 720p or 1080p without a prompt. Reframe is unavailable on LTX 2.3 Fast, LTX 2.5 Fast and LTX 2.5 Pro.",
    pricingNotes: "Any price shown on an example is a current estimate for a new video. With LTX 2.5, text-to-video and image-to-video pricing depends on output duration and resolution. Audio-to-video pricing follows the length of the source recording. Check the quote before generating.",
    faq: [
      {
        question: "Where can I find LTX 2.3 prompt examples?",
        answer: "Look for LTX 2.3 Pro or LTX 2.3 Fast in this gallery. Open a video to see the original prompt and settings, then check the linked model page for supported modes. Use Next to browse earlier examples, including LTX 2. Check the version label to distinguish them from LTX 2.5 clips.",
      },
      {
        question: "How should I structure an LTX 2.3 prompt?",
        answer: "Start with the subject and a single action. Add the camera direction and the visual style. For image-to-video, describe what changes after the first frame. Keep the LTX 2.3 version, duration and framing the same when you compare prompts.",
      },
      {
        question: "What are the best LTX 2.5 prompt examples to start from?",
        answer: "Choose an LTX 2.5 clip with a single action that is easy to follow. Read the prompt and replay the shot. Which words describe the movement of the subject? Which tell the camera where to go?",
      },
      {
        question: "How should I structure an LTX 2.5 prompt?",
        answer: "Describe the shot in the order it unfolds. Try “Close-up of a blue bowl on a potter’s wheel in soft daylight. The wheel slows to a stop. The camera stays still.” Change one instruction at a time to see its effect.",
      },
      {
        question: "What settings matter most for LTX 2.5 outputs?",
        answer: "For text or image prompts, compare duration, aspect ratio, resolution and frame rate. Keep the model and first image the same when testing a camera move. In audio-to-video mode, start by checking the length of the recording.",
      },
      {
        question: "How should I prompt LTX 2.5 for image-to-video?",
        answer: "Let the first image establish the subject and setting. Describe what moves, what stays still and where the camera ends up. For a photo of a bowl, try “The bowl turns slowly. The camera moves closer until the glaze fills the frame.”",
      },
      {
        question: "Which LTX model should I use: LTX 2.5 Pro or LTX 2.5 Fast?",
        answer: "For a 12-second voice recording, choose Fast. Pro accepts up to 10 seconds of source audio. For a shorter clip that fits both models, compare the same prompt and inputs, watch the full movement and check each quote.",
      },
      {
        question: "Can I use a voice reference in LTX 2.5 audio-to-video?",
        answer: "Use a recording as the source audio. Choose 2–10 seconds with Pro or 2–20 seconds with Fast. A prompt is required unless you add a first image. Try “She looks up as the narrator pauses.” This mode does not clone a voice to read a new script.",
      },
    ],
  },
  pika: {
    heroTitle: 'Pika 2.2 video examples',
    subtitle: 'Watch Pika 2.2 results, then inspect each video’s prompt, settings and current price estimate.',
    intro:
      'Explore Pika 2.2 results by watching the complete clip. Open a video for the prompt and settings used, then adapt the idea in your workspace. An example is a starting point, not a repeatable motion template; check your new result and current quote before using it.',
    promptPatterns:
      'Describe the subject, one clear action, the visual style and a concise camera direction. Change one instruction at a time when testing a variant.',
    strengthsLimits:
      'Watch the full clip for subject consistency, readable motion and a stable ending. A thumbnail cannot confirm how a transition behaves.',
    pricingNotes:
      'The video detail shows its current price estimate. Duration and output settings affect the new quote in the workspace; check it before generating variants.',
    faq: [
      {
        question: 'What is the best way to reuse Pika examples?',
        answer: 'Open a relevant video for its prompt and settings. Adapt the subject or style, then review the new result rather than assuming identical motion.',
      },
      {
        question: 'Are Pika examples suitable for social ad variants?',
        answer: 'They can inspire short-form variants. Check the full result, format and usage requirements before publishing.',
      },
      {
        question: 'How do I keep Pika costs predictable?',
        answer: 'Choose the intended duration and output settings, then check the current quote before each batch.',
      },
    ],
  },
  hailuo: {
    ...getEvergreenExampleFamilyCopy('en', 'MiniMax (Hailuo)'),
    summary: "Each MiniMax or Hailuo example keeps the name of the model that generated it. Compare motion, scene continuity and any audio across the full clip. Use the H3 and H3 Max model pages to check the inputs and settings available for your project.",
    promptPatterns: "Start with the subject, one clear action and camera direction. Add scene or sound instructions when relevant to the selected model. For reference-based work, give each permitted source a clear role and check that the model supports that input.",
    strengthsLimits: "Judge the full result: subject identity, motion, framing and any generated audio. H3 Max, H3 and older Hailuo models have different modes and output choices. An example shows one result; it does not establish perfect consistency or identical controls across the family. H3 Max Recast and Relight are specialized source operations, separate from mixed-reference creation. Recast accepts 5–30-second sources, with each shot at most 15 seconds; Relight needs prepared 24 fps timing and alone offers 2K. New H3 Max Extend, Insert and Reframe remain pending. These operations do not transfer to H3 or older Hailuo models.",
    pricingNotes: "Compare H3 and H3 Max using the same prompt and output settings. Open each video to check its settings and any current price estimate. Start with a short shot and check the new quote before making a longer version.",
    faq: [
      {
        question: "Why are MiniMax H3 and H3 Max in the Hailuo gallery?",
        answer: "This gallery brings together MiniMax video models, including H3, H3 Max and earlier Hailuo versions. The label on each video identifies the model used. Older examples do not represent the capabilities of H3 or H3 Max.",
      },
      {
        question: "How do I choose between MiniMax H3 and H3 Max?",
        answer: "Open the H3 versus H3 Max comparison and their model pages. Compare the available inputs, resolution choices and current quote against your target output, then inspect examples made with the exact model you plan to use.",
      },
      {
        question: "Can I reuse a MiniMax example in my workspace?",
        answer: "Open its detail page, inspect the prompt and recorded settings, then use the recreation action. Add your own required media and review the current quote before generating; a public example does not grant access to private source files.",
      },
    ],
  },
  grok: {
    metaTitle: 'Grok Imagine Video 1.5 Examples, Prompts & Settings | MaxVideoAI',
    heroTitle: 'Grok Imagine Video 1.5 examples and prompts',
    subtitle: 'Grok Imagine Video 1.5 examples for text-to-video, opening-image animation, and reference-guided clips.',
    intro:
      'Explore xAI’s Grok Imagine Video 1.5 in MaxVideoAI through text-to-video, image-to-video from one opening image, and video guided by one to seven reference images. Treat the gallery as evidence for choosing an input strategy, not as a promise that one prompt works for every mode. Text starts are useful when composition can be invented from the brief. An opening image is better when the first composition, subject placement, wardrobe, product, or palette already exists. A reference set is appropriate when several permitted images have separate jobs, such as identity, object design, environment, or lighting. Review prompt, mode, duration, resolution, framing, and accepted output together. A visually attractive result does not by itself prove reference fidelity, readable incidental text, stable hands, or continuity through the final beat. Compare examples with the same acceptance criteria and keep likeness consent, source rights, and brand safety in the production review.',
    promptPatterns:
      'For text-to-video, state the subject, action, camera, and light, then describe the ending that should still be visible when the clip stops. Keep one main action and one camera intention so motion failures are diagnosable. For an opening image, describe only the motion that should develop: what remains fixed, what moves, how the camera reacts, and which visual details must survive. Do not ask the prompt to redesign the source and preserve it at the same time. For reference work, assign a clear role to each reference instead of repeating visual detail. Name the images in order, identify which one controls the person, garment, object, location, or palette, and explain how those roles meet in a single shot. One or two precise references can be clearer than seven conflicting sources. Put negative constraints after the positive shot direction and reserve them for visible failure risks such as unwanted logos, duplicate subjects, extra limbs, accidental captions, or a camera cut. When comparing two prompts, change one variable and keep source images, duration, resolution, and framing stable.',
    strengthsLimits:
      'Start with text, an opening image or several reference images. Text and image workflows can use the higher output tier shown by the model route, while reference mode is limited to its displayed 480p or 720p choices. The opening image owns framing in image-to-video, so a separate aspect-ratio promise should not be inferred. Reference mode accepts images, not a source video, audio track, or generic document. More references increase direction complexity and should not be treated as automatic consistency. Evaluate opening readability, subject identity, motion, anatomy and geometry, unwanted text or watermarks, and the final beat separately. The family page does not claim native audio, direct xAI execution, guaranteed lip sync, perfect typography, or controls absent from the selected mode. Queue behavior, availability, and exact pricing can change without changing the creative contract, so use the live model details and pre-render quote. For a high-stakes likeness or product, run a short diagnostic first, inspect every frame, and keep a human approval step before publication.',
    pricingNotes:
      'Check the quote for your chosen settings before you generate the video. Start with a short 480p or 720p reference diagnostic, or a 720p text or image test, before moving an approved direction to the higher settings offered by that mode. The reference quote must receive the actual number of images rather than a generic text-video assumption. Compare cost only when mode, duration, resolution, and reference count match. Keep rejected attempts in the production record so speed and stability are not judged only from successful examples.',
    faq: [
      { question: 'Can Grok start from an image?', answer: 'Yes. Image-to-video uses one opening image and asks the prompt to direct motion from that composition. Reference-to-video accepts a set of images with named roles. Choose the opening-image route for one authoritative frame and the reference route when identity, object, setting, or palette must come from separate permitted sources.' },
      { question: 'How many references can I use?', answer: 'The reference workflow accepts one to seven images. Capacity is not a target: use only the sources needed for the brief, give each one a distinct purpose, and remove redundant or contradictory material. Keep the image order stable while testing prompts so fidelity changes can be attributed to the instruction rather than a reordered set.' },
      { question: 'Where can I see which settings are available?', answer: 'The Grok Imagine Video 1.5 model page lists the controls for each mode. Create shows the current quote for the mode, duration, resolution and references you choose.' },
      { question: 'How should I review a Grok example?', answer: 'Check whether the opening composition or named references remain recognizable, then score motion, camera, anatomy, geometry, unwanted text, watermarking, and the final beat. Review the whole clip rather than one thumbnail, and treat any requested but missing behavior as evidence rather than explaining it away after generation.' },
    ],
  },
  flux: {
    "metaTitle": "FLUX 3, FLUX 3 Draft & FLUX 3 Max Examples | MaxVideoAI",
    "heroTitle": "FLUX 3, FLUX 3 Draft & FLUX 3 Max examples",
    "subtitle": "Explore FLUX 3, FLUX 3 Draft and FLUX 3 Max videos with original prompts and settings. Each clip keeps its model label.",
    "heroLink": { "label": "Explore FLUX 3 Max", "href": "/models/flux-3-max" },
    "intro": "Explore FLUX 3 and FLUX 3 Draft videos with their original prompts, settings and source workflows. Both support text-to-video, opening-image animation, first-and-last-frame transitions and a separate Extend workflow for continuing an existing clip. Draft offers 720p exploration; standard FLUX 3 has its own higher-resolution option. FLUX 3 Max is a post-trained variant of Black Forest Labs’ FLUX 3 Video, with optional generated audio, 5–20-second clips, timed keyframes and 720p or upscaled 1080p output. Each video keeps the exact model that generated it. Compare the selected model’s controls and current quote before creating a new clip.",
    "promptPatterns": "Write one clear scene: a subject, a physical action, a camera move and an ending. For image-to-video, describe what moves while preserving the starting composition. For a first-and-last-frame transition, use compatible images and explain the movement between them. With Max audio enabled, identify the speaker, put the spoken words in quotation marks and describe the background sound. Keep dialogue short enough for the requested duration. Review the complete result, including motion, hands, reflections and sound, before choosing a take.",
    "strengthsLimits": "Compare Max, standard and Draft using the same creative brief, but judge each actual output independently. A Draft or standard clip is not evidence of Max quality. Image references guide the shot; they do not guarantee perfect identity or geometry. Max offers optional audio and 1080p through upscaling. Standard and Draft have their own controls, including the separate Extend workflow. Check the selected model page for exact input limits and supported settings. Standard FLUX 3 and Draft also support 1–10 timed keyframes. FAST Edit belongs only to standard FLUX 3 at 720p and inherits source timing, framing and audio. Enhance needs your own eligible native Draft and a qualified paired cache; a public MP4 or Draft Extend result cannot supply it. Enhance has a separate quote and does not transfer to Max.",
    "pricingNotes": "The quote depends on the model, duration, resolution and workflow. Check the current price before generation and keep the same settings when comparing two models. The amount displayed in MaxVideoAI is the customer price; provider promotions are not a promise of a matching customer discount.",
    "faq": [
      {
        "question": "Which videos were generated with FLUX 3 Max?",
        "answer": "Read the model label attached to each video. The gallery also contains standard FLUX 3 and Draft videos; those results keep their original labels."
      },
      {
        "question": "Can FLUX 3 Max generate audio?",
        "answer": "Yes. Enable generated audio and describe dialogue, music or ambient sound in the prompt. You can turn audio off for a silent clip."
      },
      {
        "question": "Can I use a first and last image?",
        "answer": "Yes. Choose the first-and-last-frame workflow and provide both images. Match their subject and perspective, then describe a plausible transition."
      },
      {
        "question": "Can I guide FLUX 3 Max with timed keyframes?",
        "answer": "Yes. Place 1–10 images at selected positions on the 24 fps timeline. These images guide visual states at specific moments; they are not free character references or guaranteed editing cuts. Describe the motion between compatible images and review the resulting transitions."
      },
      {
        "question": "Which FLUX model can extend a video?",
        "answer": "Use the separate Extend workflow on standard FLUX 3 or FLUX 3 Draft. The Max integration has its own generation modes."
      }
    ]
  },
};
