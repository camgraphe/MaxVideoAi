import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeShotBook } from '../frontend/server/seedance-26/review';
import { imageDirection, referenceCue } from '../frontend/server/seedance-26/production-references';
import treatments from '../docs/model-launch/seedance-2-6/direction.json';
import imageStudies from '../docs/model-launch/seedance-2-6/preview-prompts.json';

const dir = resolve(dirname(fileURLToPath(import.meta.url)), 'seedance-26-review');
const source = (name: string) => readFileSync(resolve(dir, name), 'utf8');

function preview(name: string) {
  const study = imageStudies.find(s => s.name === name);
  if (!study || !/^[a-z-]+$/.test(name)) throw new Error('Missing study ' + name);
  const bytes = readFileSync(resolve(dir, '../../docs/model-launch/seedance-2-6/previews', name + '.webp'));
  return { ...study, src: 'data:image/webp;base64,' + bytes.toString('base64') };
}

export function renderBook(technical = false) {
  const book = makeShotBook(technical);
  const main = technical ? [] : treatments.map(t => {
    const shot = book.shots.find(s => s.id === t.id && s.price);
    if (!shot) throw new Error('Missing film ' + t.id);
    return { ...t, requires: shot.requires, keys: [t.id + '-in', t.id + '-out'] };
  });
  const options = book.shots.filter(s => s.category === 'later').map(shot => {
    const parent = main.find(b => shot.requires.includes(b.id));
    if (!parent) throw new Error('Missing source ' + shot.id);
    const frame = shot.id === 'peloton' ? 0 : 1;
    return {
      id: shot.id, requires: [], labels: ['Plan envisagé · ' + parent.title, 'Variante · ' + shot.title],
      keys: [parent.keys[frame], shot.id + '-option'],
    };
  });
  const boards = [...main, ...options];
  const images = Object.fromEntries([...new Set(boards.flatMap(b => b.keys))].map(k => [k, preview(k)]));
  const directions = Object.fromEntries(book.shots.flatMap(shot => {
    const guide = imageDirection(shot);
    return guide ? [[shot.id, guide]] : [];
  }));
  const data = JSON.stringify({ ...book, boards, images, technical, directions, referenceCue: technical ? '' : referenceCue }).replaceAll('<', '\\u003c');
  return source('index.html')
    .replace('/* style */', () => source('review.css'))
    .replace('/* script */', () => source('review.js'))
    .replace('<!-- book -->', () => data);
}

if (require.main === module) {
  const [, , destination, flag] = process.argv;
  if (!destination?.endsWith('.html') || (flag && flag !== '--technical')) {
    throw new Error('Usage: scripts/seedance-26-review.ts /private/output.html [--technical]');
  }
  const technical = flag === '--technical';
  const book = makeShotBook(technical);
  writeFileSync(destination, renderBook(technical), { mode: 0o600 });
  console.log('Seedance 2.6 · ' + book.shots.length + ' fiches · ' + book.digest.slice(0, 10) + ' · ' + destination);
}
