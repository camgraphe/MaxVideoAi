import films from './magi-2-reviewed-films.json';

// Public images and the dedicated watch page for the same approved film.
// Neither the original video nor its generation inputs should be inferred from a preview.
const directory = `https://media.maxvideoai.com/marketing-media/${films.watch.copyId}/`;

export const magiWatchExample = {
  title: 'The Last Second',
  watch: '/video/magi-2-desert-watch',
  duration: Math.round(films.watch.duration),
  poster: directory + 'bfbc173a9e81e6e0a48fd8d1b5462fc4f7524131c4643c62d982a2e165e2a72f.jpg',
  references: films.watch.inputs.map(({ sha256, ext, width, height }) => ({
    src: `${directory}${sha256}.${ext}`,
    width,
    height,
  })),
} as const;
