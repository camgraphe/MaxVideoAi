import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { plannedShots } from '../frontend/server/seedance-26/shot-list';
import scenes from '../docs/model-launch/seedance-2-6/storyboards.json';
import { getRuntimeModelById } from '../frontend/config/model-runtime';

const sharp = createRequire(new URL('../frontend/package.json', import.meta.url))('sharp');
const shots = plannedShots();
const write = process.argv[2] === '--write' && !process.env.VERCEL && !process.env.CI;
const path = 'frontend/config/seedance-26-public-recipes.json';

async function project() {
  const records = [];
  for (const { id, model, kind, names, width, height } of scenes) {
    const shot = shots.find(s => s.id === id && s.engineId === model);
    const modeByKind: Record<string, string> = { create: 't2v', image: 'i2v', frames: 'i2v',
      references: 'ref2v', modify: 'v2v', extend: 'extend' };
    const source = shot?.category === 'later' ? scenes.find(t => t.id === shot.requires.at(-1) && t.model === model) : null;
    const expected = source ? [...(kind === 'references' ? source.names : [source.names[id === 'peloton' ? 0 : 1]]),
      id + '-option'] : [id + '-in', id + '-out'];
    if (!shot || shot.mode !== modeByKind[kind] || !shot.durationSec || !shot.resolution ||
        !['seedance-2-6','seedance-2-6-flash'].includes(model) || !/^[a-z-]+$/.test(id) ||
        names.join(',') !== expected.join(',') ||
        (shot.category === 'later' ? !source || (kind === 'references' ? ![2,3].includes(shot.requires.length) : shot.requires.length !== 1)
          : shot.category !== 'page' || shot.requires.length !== (kind === 'frames' ? 2 : kind === 'image' ? 1 : 0))) {
      throw new Error('Review scene ' + id);
    }
    const { publication } = getRuntimeModelById(model)!;
    const visible = publication.app.published && publication.model.published;
    const { mode, durationSec, resolution, aspectRatio, generateAudio: audio, prompt } = shot;
    const frames = [];
    for (const name of names) {
      // Only explicitly listed illustration bytes leave the book. Never use as generation inputs.
      const bytes = readFileSync('docs/model-launch/seedance-2-6/previews/' + name + '.webp');
      const info = await sharp(bytes).metadata();
      if (info.format !== 'webp' || info.width !== width || info.height !== height ||
          (width > height ? '16:9' : '9:16') !== aspectRatio) throw new Error('Illustration geometry mismatch ' + name);
      const base = '/assets/model-examples/' + model;
      const url = base + '/' + name + '.webp';
      const target = 'frontend/public' + url;
      const old = existsSync(target) ? readFileSync(target) : null;
      if (write && visible && !old?.equals(bytes)) {
        mkdirSync('frontend/public' + base, { recursive: true });
        writeFileSync(target, bytes);
      } else if (write && !visible && old?.equals(bytes)) {
        // Remove only an unmodified derivative previously copied from this exact source.
        unlinkSync(target);
      } else if (visible ? !old?.equals(bytes) : old !== null) throw new Error('Stale illustrated scene ' + name);
      frames.push({ id: name, url, width, height });
    }
    if (visible) records.push({ model, kind, frames, id: 'scene-' + id, mode, prompt, settings: { durationSec, resolution, aspectRatio, audio } });
  }
  const next = JSON.stringify(records, null, 2) + '\n';
  if (write) writeFileSync(path, next);
  else if (readFileSync(path, 'utf8') !== next) throw new Error('Regenerate public recipes for the selected release stage.');
  console.log(records.length, 'public recipes for Seedance 2.6');
}

project().catch(error => { console.error(error); process.exitCode = 1; });
