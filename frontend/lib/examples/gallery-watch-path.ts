import { buildVideoWatchPath } from '@/lib/video-seo-canonical';

// Public redirects verified on 2026-12-15. Recheck when changing a watch slug.
// Only used for outbound links. Approval, watch routing and robots stay separate.
const gallerySlugs = new Map([
  ['job_ff94f180-0a2f-4f2b-acb2-bda8352fa9d9', 'seedance-2-5-hard-bounce-ai-music-video'],
  ['29f50b9a-1513-487b-99ec-1aff2af86e5e', 'seedance-2-5-giant-kung-fu-cat'],
  ['job_85e2a105-108b-4328-9360-74a99c9d016c', 'seedance-2-5-california-pop-cursor-ad'],
  ['c474084a-6b30-4d6c-a48d-4615e0e8b36d', 'seedance-2-5-fpv-camera-path-landmark-city'],
  ['71a6ecd6-2daf-490a-90e7-774a714e9cb3', 'dreamina-seedance-2-0-mini-pov-canyon-dive'],
  ['job_8ac56521-e2ab-484a-9b7b-942d24bb013c', 'seedance-2-0-cinematic-heist-video-prompt-example-8ac56521'],
  ['job_d17b4c77-fa66-43d5-b5d7-15babc6515fb', 'seedance-2-0-fast-space-dog-red-button-example-d17b4c77'],
  ['job_528fe01f-e2ea-4cc0-850c-e98190a17473', 'seedance-2-0-fast-comedy-short-raincoat-umbrella-example-528fe01f'],
  ['job_bb6af195-6e1b-4f48-a138-ae28662aba79', 'seedance-2-0-fast-product-ad-example-hyper-dynamic-cinematic-action-sequence-bb6af195'],
  ['job_452f05f2-ec3e-4660-9f68-888ca89f86cf', 'seedance-2-0-fast-ecommerce-product-ad-example-storyboard-to-video-452f05f2'],
  ['mbp_7e060bdfd40bf06483e586b69a6597f9e005e1616a03926c482b6da1b244bd6e', 'salt-seedance-2-5-flash'],
  ['job_ca709075-e1a2-46a3-88b3-672ffd94443d', 'wan-3-prime-ai-match-cut-transitions'],
  ['job_ff871126-fd52-430d-af68-aa75b2c3bd0a', 'wan-3-city-instrument-ai-music-video'],
  ['job_external_fal_fa631c836a5a7905ab77206bc87be7f16721d99e', 'kling-4-2d-animation-nilo-drum'],
  ['job_external_fal_7ba203855713484c19652a8a3ef9412b6eac98fe', 'kling-4-character-reference-the-next-one'],
  ['cf38a49a-e3fe-4f41-981c-cea5f8408d61', 'grok-imagine-video-1-5-outdoor-cinema'],
]);

export function galleryWatchPath(id: string) {
  return buildVideoWatchPath(id, gallerySlugs.get(id));
}
