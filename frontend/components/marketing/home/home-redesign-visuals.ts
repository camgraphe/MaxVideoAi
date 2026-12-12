import {
  BadgeCheck,
  BadgeDollarSign,
  Atom,
  AudioWaveform,
  BarChart3,
  Box,
  Clapperboard,
  Film,
  ImageIcon,
  Images,
  Layers3,
  Mic2,
  RefreshCcw,
  RotateCw,
  SlidersHorizontal,
  Sparkles,
  SplitSquareHorizontal,
  Type,
  Video,
  type LucideIcon,
} from 'lucide-react';
import type { ToolIconKey } from '@/components/marketing/home/home-redesign-types';

export const TOOL_ICONS: Record<ToolIconKey, LucideIcon> = {
  text: Film,
  image: Images,
  video: Clapperboard,
  generateImage: Sparkles,
  character: Layers3,
  angle: RotateCw,
  extend: SplitSquareHorizontal,
  retake: RefreshCcw,
  audio: Mic2,
  compare: SlidersHorizontal,
};

export const TOOLBOX_VISUALS: Record<string, string> = {
  'text-to-video':
    'https://media.maxvideoai.com/renders/301cc489-d689-477f-94c4-0b051deda0bc/a89d8b58-3c6b-4de6-bf1d-88982b2a33da.jpg',
  'image-to-video':
    'https://media.maxvideoai.com/renders/301cc489-d689-477f-94c4-0b051deda0bc/b527318e-2b66-4da2-8ac3-e82155c9806b.jpg',
  'video-to-video':
    'https://media.maxvideoai.com/renders/301cc489-d689-477f-94c4-0b051deda0bc/84413a86-180e-4b46-81f8-0459fb0e905f.jpg',
  'generate-image':
    'https://media.maxvideoai.com/renders/301cc489-d689-477f-94c4-0b051deda0bc/3bfdfcb2-3c20-4b84-9fd5-e3645810d45a.jpg',
  'character-builder':
    'https://media.maxvideoai.com/rendersthumbs/301cc489-d689-477f-94c4-0b051deda0bc/d9851ed8-4db8-4f0c-a547-39d972bd9b64.webp',
  'angle-tool':
    'https://media.maxvideoai.com/rendersthumbs/301cc489-d689-477f-94c4-0b051deda0bc/c82407ca-701a-447a-878f-491338658cd0.webp',
  upscale:
    'https://media.maxvideoai.com/renders/301cc489-d689-477f-94c4-0b051deda0bc/06c83b77-46aa-4aff-b687-dbeeb6bcbf22.jpg',
  'compare-engines':
    'https://media.maxvideoai.com/renders/301cc489-d689-477f-94c4-0b051deda0bc/de3b13d9-e5b0-4c09-993e-89039642f9fa.jpg',
};

export const REFERENCE_WORKFLOW_VISUALS = [
  '/assets/marketing/reference-workflow-source-image.webp',
  '/assets/marketing/reference-workflow-character-consistency.webp',
  '/assets/marketing/reference-workflow-angle-composition.webp',
  '/assets/marketing/reference-workflow-final-video.webp',
] as const;

export const HERO_VIDEO_ORDER = ['happywan', 'seedance-2-5', 'wan-3', 'kling-v4', 'minimax-h3'] as const;
// Kept separate so the legacy reel and its first-paint image remain unchanged.
export const CINEMA_OPENING = {
  id: 'magi-2',
  title: 'The Leap',
  duration: 10,
  watch: '/video/magi-2-the-leap',
  videoSrc: 'https://media.maxvideoai.com/marketing-media/00233182-80e7-404e-bdc9-e6db3702f999/529a4a8ee5e03fd6234fa499c0f3796a70963a978698321620565bcb6f8b4ebe.mp4',
} as const;

export const HOME_HERO_IMAGE_URL = '/assets/home/home-hero-reference.webp';

export const HERO_VIDEO_MODE_LABELS: Record<string, string> = {
  happywan: 'reference-to-video',
  'flux-3-max': 'text-to-video',
  'minimax-h3': 'text-to-video',
  'seedance-2-5': 'text-to-video',
  'wan-3': 'text-to-video',
  'kling-v4': 'text-to-video',
  'kling-3-pro': 'image-to-video',
  'ltx-2-5-pro': 'image-to-video',
};

export const HERO_VIDEO_CHIPS: Record<string, string[]> = {
  happywan: ['Action', 'Native audio'],
  'flux-3-max': ['Fantasy', 'Native audio'],
  'minimax-h3': ['Action', 'Native audio'],
  'seedance-2-5': ['Action', 'Cinematic'],
  'wan-3': ['Music video', 'Realism'],
  'kling-3-pro': ['Cinematic', 'Camera move'],
  'ltx-2-5-pro': ['Fast', 'Image control'],
};

export const PROOF_ICONS: Record<string, LucideIcon> = {
  engines: Atom,
  providers: Box,
  textToVideo: Type,
  imageToVideo: ImageIcon,
  videoToVideo: Video,
  audio: AudioWaveform,
  fourK: BadgeCheck,
  successfulGenerations: BarChart3,
};

export const KLING_3_PRO_HERO_RENDER = {
  posterSrc:
    'https://media.maxvideoai.com/renders/301cc489-d689-477f-94c4-0b051deda0bc/01245e62-6bb2-4d5d-89c6-c60923a004ad.jpg',
  videoSrc:
    'https://media.maxvideoai.com/renders/301cc489-d689-477f-94c4-0b051deda0bc/7b1f1c7b-f7f0-473e-9610-82723604b690.mp4',
  resolution: '16:9',
  duration: '0:12',
  estimateValue: '$2.63',
  estimateMeta: '12s generation',
} as const;

export const HERO_ENGINE_MEDIA: Record<
  string,
  {
    posterSrc: string;
    videoSrc?: string;
    chips?: string[];
    resolution: string;
    duration: string;
    estimateValue?: string;
    estimateMeta?: string;
    price?: string;
    imageAlt?: string;
  }
> = {
  happywan: {
    posterSrc: '/hero/showcase-happywan-one-hand-free-34s.webp',
    videoSrc: 'https://media.maxvideoai.com/editorial/public/model-examples/happywan/abe5d42f2599545d2b638f1732c5aeac599398a9b36b68bdd287db9fa4111d13.mp4',
    resolution: '16:9',
    duration: '0:34',
  },
  'flux-3-max': {
    posterSrc: '/hero/showcase-flux-3-max-uncrowned-18s.webp',
    videoSrc: 'https://media.maxvideoai.com/user-assets/by-content/c780259ed79d025b4ac74ccc513f18bf/4f6d6a092189ae292be5d06216af34edbbc9bd6ee553182a8f7c96f2b3a495eb.mp4',
    resolution: '16:9',
    duration: '0:18',
  },
  'minimax-h3': {
    posterSrc: '/hero/showcase-minimax-h3-flight-15s.webp',
    videoSrc:
      'https://media.maxvideoai.com/renders/301cc489-d689-477f-94c4-0b051deda0bc/5632c9c8-b6d1-4b76-85ca-e32c0643e49f.mp4',
    resolution: '26:15',
    duration: '0:15',
  },
  'seedance-2-5': {
    posterSrc: '/hero/showcase-seedance-2-5-cat-15s.webp',
    videoSrc:
      'https://media.maxvideoai.com/renders/301cc489-d689-477f-94c4-0b051deda0bc/6f085820-dad0-46e2-8b3e-7d50094fb2c4.mp4',
    resolution: '16:9',
    duration: '0:15',
  },
  'wan-3': {
    posterSrc: '/hero/showcase-wan-3-city-22s.webp',
    videoSrc:
      'https://media.maxvideoai.com/renders/301cc489-d689-477f-94c4-0b051deda0bc/c63e754c-4e7b-4fbb-82e8-7fc876fda7bb.mp4',
    resolution: '16:9',
    duration: '0:22',
  },
  'kling-v4': {
    posterSrc: '/hero/showcase-kling-v4-meter-running-18s.webp',
    videoSrc: 'https://media.maxvideoai.com/editorial/public/model-examples/kling-v4/14376d1dc25458e30331e102079434120cd794aa02c1f50ddb4cdf2a10371037.mp4',
    resolution: '16:9',
    duration: '0:18',
  },
  'kling-3-pro': {
    ...KLING_3_PRO_HERO_RENDER,
  },
  'ltx-2-5-pro': {
    posterSrc:
      'https://media.maxvideoai.com/user-asset-thumbs/by-content/c780259ed79d025b4ac74ccc513f18bf/eca62625821feb6bd76c6e023a43988bc8ea18508c783bc6adf4973f172b8d75.jpeg',
    videoSrc:
      'https://media.maxvideoai.com/media-assets/by-content/c780259ed79d025b4ac74ccc513f18bf/2506829a4f4f3d7e5d2bd864a701fc6cc2fb7c53182f7a7f5ca10cc580c70aa8.mp4',
    resolution: '16:9',
    duration: '0:06',
    estimateValue: '$0.72',
    estimateMeta: '6s generation',
  },
  'seedance-2-0': {
    posterSrc: '/hero/showcase-seedance-2-0-business-workflow.webp',
    videoSrc:
      'https://media.maxvideoai.com/renders/301cc489-d689-477f-94c4-0b051deda0bc/9d6811c9-226c-44bd-8b56-b3aa74039d59.mp4',
    resolution: '16:9',
    duration: '0:05',
  },
  'veo-3-1': {
    posterSrc: '/hero/showcase-veo-3-1.webp',
    resolution: '16:9',
    duration: '0:05',
  },
  'veo-3-1-lite': {
    posterSrc:
      'https://media.maxvideoai.com/renders/301cc489-d689-477f-94c4-0b051deda0bc/8729a3ad-aa8e-470d-85e5-558a5f897893.jpg',
    videoSrc:
      'https://media.maxvideoai.com/renders/301cc489-d689-477f-94c4-0b051deda0bc/4e4954fc-513a-4345-945c-41adba7ec26a.mp4',
    chips: ['Cinematic', 'Audio'],
    resolution: '16:9',
    duration: '0:08',
    estimateValue: '$0.52',
    estimateMeta: '8s generation',
    imageAlt: 'Veo 3.1 Lite romantic train-station reunion generated with MaxVideoAI.',
  },
  'ltx-2-3-pro': {
    posterSrc:
      'https://media.maxvideoai.com/renders/301cc489-d689-477f-94c4-0b051deda0bc/983f1a91-97d7-40bf-b857-3c5fdbfa6162.jpg',
    videoSrc: 'https://media.maxvideoai.com/renders/marketing/4334436e-af77-48ff-a9df-fd6bf7f140db.mp4',
    resolution: '16:9',
    duration: '0:10',
    estimateValue: '$0.78',
    estimateMeta: '10s generation',
  },
  'happy-horse-1-1': {
    posterSrc:
      'https://media.maxvideoai.com/renders/301cc489-d689-477f-94c4-0b051deda0bc/a3182fc5-e993-4a3b-9b5a-805997bd3e68.jpg',
    videoSrc: 'https://media.maxvideoai.com/renders/marketing/f808f22b-c463-421f-b5dc-ec6c898ece40.mp4',
    resolution: '16:9',
    duration: '0:10',
    estimateValue: '$1.82',
    estimateMeta: '10s generation',
    price: '$0.18/sec',
  },
  'sora-2': {
    posterSrc: '/hero/showcase-sora-2.webp',
    resolution: '16:9',
    duration: '0:05',
  },
};

export const BEST_FOR_CARD_VISUALS: Record<string, { imageSrc: string; icon: LucideIcon }> = {
  'cinematic-realism': { imageSrc: '/hero/best-for-cinematic-realism.webp', icon: Clapperboard },
  'image-to-video': { imageSrc: '/hero/best-for-image-to-video.webp', icon: ImageIcon },
  'fast-drafts': { imageSrc: '/hero/best-for-fast-drafts-city.webp', icon: Sparkles },
  ads: { imageSrc: '/hero/best-for-product-ads.webp', icon: BadgeDollarSign },
};

export const COMPARISON_CARD_MEDIA: Record<string, { imageSrc: string; imageAlt: string }> = {
  'seedance-upgrade': {
    imageSrc: '/hero/best-for-cinematic-realism.webp',
    imageAlt: 'Cinematic AI video comparison preview for Seedance models.',
  },
  'ltx-legacy-fast': {
    imageSrc: '/hero/best-for-fast-drafts-city.webp',
    imageAlt: 'Fast draft AI video comparison preview for LTX models.',
  },
  'ltx-seedance': {
    imageSrc: '/hero/showcase-seedance-2-0-business-workflow.webp',
    imageAlt: 'AI video comparison preview between LTX and Seedance.',
  },
  'ltx-veo': {
    imageSrc: '/hero/best-for-image-to-video.webp',
    imageAlt: 'AI video comparison preview between LTX and Veo.',
  },
  'kling-ltx': {
    imageSrc: '/hero/showcase-kling-3-pro.webp',
    imageAlt: 'Camera motion AI video comparison preview between Kling and LTX.',
  },
  'sora-standard-pro': {
    imageSrc: '/hero/showcase-sora-2.webp',
    imageAlt: 'AI video comparison preview for Sora models.',
  },
};
