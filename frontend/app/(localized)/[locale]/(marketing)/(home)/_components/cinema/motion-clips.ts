import createMedia from '@/config/model-cinematic-create-media.json';

type Clip = typeof createMedia.motionSource;

// Same two reviewed clips as the public Seedance 2.5 Flash motion control example.
// Keep the client payload limited to the public display files and geometry.
function displayClip({ src, poster, width, height }: Clip) {
  return { src, poster, width, height };
}

export const motionClips = {
  source: displayClip(createMedia.motionSource),
  result: displayClip(createMedia.motionResult),
};
