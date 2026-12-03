type FilmDimensions = { duration: number; width: number; height: number };
type CreatorFilm = FilmDimensions & { src: string; poster: string };

const films: Readonly<Partial<Record<string, FilmDimensions>>> = {
  'officiel-pr-067': { duration: 30.04, width: 480, height: 854 },
  'officiel-pr-088': { duration: 29.97, width: 480, height: 854 },
  'officiel-pr-102': { duration: 20.06, width: 540, height: 960 },
  'officiel-rs-mamies-001': { duration: 25.54, width: 480, height: 854 },
  'officiel-rs-mamie-parkour-001': { duration: 20.71, width: 480, height: 854 },
};

// Only editorial identities can address bundled films. Community posts stay on their original network.
export function creatorFilmFor(editorialId: string): CreatorFilm | undefined {
  if (!Object.hasOwn(films, editorialId)) return undefined;
  const film = films[editorialId];
  if (!film) return undefined;
  const asset = '/assets/creators/films/' + editorialId.slice('officiel-'.length);
  return { ...film, src: asset + '.mp4', poster: asset + '.webp' };
}
