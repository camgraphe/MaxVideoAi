import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import edition from '../docs/model-launch/seedance-2-6/cinema.json';
import standard from '../content/models/en/seedance-2-6.json';
import type { Shot } from '../frontend/server/seedance-26/shot-list';
import type { ReviewedFilm } from '../frontend/server/seedance-26/reviewed-films';

export function cinemaShot(id: string): Shot | undefined {
  if (id !== 'every-floor' && id !== 'the-drowned-heir') return;
  const film = edition[id];
  const prompt = id === 'every-floor' ? edition[id].prompt : standard.prompting.reviewedFilm.prompt;
  assert.equal(createHash('sha256').update(prompt).digest('hex'), film.promptSha256);
  return {
    id, engineId: 'seedance-2-6', category: 'launch', mode: 'ref2v', title: film.titles.fr,
    usage: film.slot, review: 'Match the master and ordered stills.', requires: [], prompt,
    aspectRatio: '16:9', durationSec: film.durationSec, resolution: '720p', generateAudio: true,
  };
}

/** Only run after confirmation of an exact public copy. Never fetch a private source. */
export async function prepareChapters(film: ReviewedFilm, publicUrl: string, sizeBytes: number, temp: string) {
  const match = edition['the-drowned-heir'];
  assert(film.slot === 'prompt' && film.sha256 === match.sha256 && film.engineId === 'seedance-2-6');
  assert.equal(publicUrl, 'https://media.maxvideoai.com/marketing-media/' + film.copyId + '/' + match.sha256 + '.mp4');
  assert(sizeBytes > 0 && sizeBytes <= 100 * 1024 ** 2);
  const response = await fetch(publicUrl, { redirect: 'error', signal: AbortSignal.timeout(60000) });
  assert(response.ok && Number(response.headers.get('content-length')) === sizeBytes
    && response.headers.get('content-type')?.split(';')[0] === 'video/mp4');
  const bytes = Buffer.from(await response.arrayBuffer());
  assert(bytes.length === sizeBytes && createHash('sha256').update(bytes).digest('hex') === match.sha256);
  const input = join(temp, 'original.mp4');
  writeFileSync(input, bytes, { flag: 'wx' });
  const dir = join('frontend/public/assets/model-examples', film.engineId);
  const frames = match.chapters.map(({ frame, still }) => {
    const name = film.sha256 + '-' + frame + '.webp';
    execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-protocol_whitelist', 'file,pipe', '-i', input,
      '-vf', 'select=eq(n\\,' + still + '),scale=640:-2', '-frames:v', '1', '-quality', '84', join(temp, name)], { timeout: 30000 });
    const data = readFileSync(join(temp, name));
    const target = join(dir, name);
    assert(data.length > 100 && data.toString('ascii', 8, 12) === 'WEBP');
    if (existsSync(target)) assert(data.equals(readFileSync(target)), 'Unexpected chapter asset');
    return { target, data };
  });
  mkdirSync(dir, { recursive: true });
  for (const { target, data } of frames) if (!existsSync(target)) writeFileSync(target, data, { flag: 'wx' });
}
