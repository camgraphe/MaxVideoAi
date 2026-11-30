import type { ReactNode } from 'react';
import type { PlatformId } from './blog-platform-guide-copy';

type PlatformProfile = { title: string; intro: ReactNode; creditDetails?: string; bestFor: string; workflow: string };

export const englishPlatformProfiles: Record<PlatformId, PlatformProfile> = {
  maxvideoai: {
    title: 'Price an individual shot before rendering',
    intro: 'For a product mock-up, you can start from a reference image, choose a compatible model and price one shot. To compare two models, keep the duration, resolution and audio settings aligned. The quote shows what each attempt will cost before you commit your media credits.',
    bestFor: 'Editors generating individual shots for an existing edit.',
    workflow: 'Reference or prompt → model and settings → quote → rendered clip.',
  },
  higgsfield: {
    title: 'Set up a shot in Cinema Studio',
    intro: 'Start with the camera position and the light you want on the subject. Cinema Studio lets you work with camera, lens and lighting controls. For a sequence, those choices give you a concrete starting point for the next angle.',
    bestFor: 'Creators who already know how they want to frame and light a scene.',
    workflow: 'Set the camera and lens, choose the lighting, then generate the shot.',
  },
  openart: {
    title: 'Assemble a sequence in Director',
    intro: 'For a short film, a shot that works on its own may still need a different length or soundtrack to fit the next scene. Director brings the scenes, characters, voices and music into one project so you can work on the sequence as a whole.',
    bestFor: 'Creators delivering a multi-scene piece with audio.',
    workflow: 'Build the scenes in Director, then assemble them with voices and music.',
  },
  overchat: {
    title: 'Overchat AI — Explore Multiple AI Video Models in One Workspace',
    intro: (
      <>
        <a href="https://overchat.ai/video/ai-video-generator">Overchat AI</a> brings several AI video generation models into a browser-based workspace, making it an option for creators who want to explore different looks without signing up for a separate service for every model. It supports text-to-video and image-to-video generation: describe a scene in a prompt, or upload a still image and guide how it should move. This approach is useful for individual social clips, concept tests, supporting footage, and early visual experiments rather than editing a finished multi-scene film on a timeline.
      </>
    ),
    creditDetails: 'Overchat AI’s Free plan includes 100 credits a day. The Mini plan costs US$15 per month on monthly billing and includes 7,000 credits a month. The platform shows the cost in credits before each generation. Unused plan credits expire at the next monthly allocation, and credits bought in one-time packs stay in your balance. Model availability, output duration, rights, and credit requirements may also vary.',
    bestFor: 'Creators exploring alternative visual styles across video models in a single web interface.',
    workflow: 'Text-to-video and image-to-video clip generation.',
  },
  krea: {
    title: 'Explore a look in Realtime and reuse it with Nodes',
    intro: 'Use the Realtime canvas when you are still deciding on a visual direction. Once you know which steps to repeat, a Nodes graph lets you run that process on a different input. That distinction matters for a series of deliverables that should share a look.',
    bestFor: 'Visual teams making variations with a repeatable process.',
    workflow: 'Explore the look on the canvas, then reuse the steps in a Nodes graph.',
  },
  kling: {
    title: 'Choose a generation mode around the shot',
    intro: 'If an edit has to land on a specific final frame, check which model and mode accept the references you already have. Frame controls and multi-shot options vary. Pick the mode for that shot before you commit credits to it.',
    bestFor: 'Creators with a defined frame or a specific multi-shot requirement.',
    workflow: 'Match the references to a supported mode, set the shot and generate.',
  },
  magnific: {
    title: 'Build a reusable process in Spaces',
    intro: 'Spaces and custom Agents suit a job you expect to run again, such as exploring a series of related visual treatments. Decide which parts of the process should stay the same across variants before generating the media.',
    bestFor: 'Teams reusing a visual workflow across multiple inputs.',
    workflow: 'Organize the work in Spaces and use an Agent for the repeatable steps.',
  },
  invideo: {
    title: 'Finish a film on an editable timeline',
    intro: 'When the deliverable is a finished video, a change to one scene can affect the rhythm of the whole piece. InVideo provides an editable timeline so you can revisit the sequence. Keep ordinary editing and AI generation separate when estimating the credits for revisions.',
    bestFor: 'Creators who need to revise and deliver an assembled film.',
    workflow: 'Assemble and revise the sequence on the timeline, then export the film.',
  },
};
