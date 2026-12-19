import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import test from 'node:test';
import { locales } from '../frontend/i18n/locales';
import lessons from '../frontend/content/academy/en.json';
import studies from '../frontend/content/academy/studies.json';
import { filmStudy } from '../frontend/lib/academy/studies';

const sharp = createRequire(new URL('../frontend/package.json', import.meta.url))('sharp');

test('film studies use distinct, full-size public frames for every translated caption', async () => {
  const scans = new Set<string>();
  for (const [id, study] of Object.entries(studies)) {
    assert.ok(lessons.some(lesson => lesson.id === id));
    assert.match(study.path, /^\/(?:video\/[a-z\d-]+|models\/[a-z\d-]+#capability-(?:modify|extend))$/);
    const english = filmStudy(id, 'en');
    assert.ok(english);
    assert.ok(english.frames.length > 1);
    for (const frame of english.frames) {
      assert.match(frame.src, /^\/academy-media\/\d\d\/study-\d+\.webp$/);
      const bytes = await readFile(new URL('../frontend/public' + frame.src, import.meta.url));
      const digest = createHash('sha256').update(bytes).digest('hex');
      assert.ok(!scans.has(digest), frame.src);
      scans.add(digest);
      const image = await sharp(bytes).metadata();
      assert.deepEqual([image.format, image.width, image.height], ['webp', 768, 432], frame.src);
      assert.ok(!image.exif && !image.xmp && !image.iptc, frame.src);
    }
    for (const locale of locales) {
      const current = filmStudy(id, locale);
      assert.ok(current);
      assert.equal(current.watch, study.path.startsWith('/video/'));
      if (current.watch || locale === 'en') assert.equal(current.source, study.path);
      else {
        assert.ok(current.source.startsWith('/' + locale + '/'));
        assert.ok(current.source.endsWith(id === '16' ? '#capability-extend' : '#capability-modify'));
      }
      assert.equal(current.film, study.film);
      assert.equal(current.model, study.model);
      assert.equal(current.title, study[locale].title);
      assert.deepEqual(current.frames.map(frame => frame.src), english.frames.map(frame => frame.src));
      for (const frame of current.frames) {
        assert.ok(frame.caption.trim() && current.text.includes(frame.caption), frame.src);
      }
    }
  }
  assert.equal(scans.size, 31);
  assert.equal(filmStudy('constructor', 'fr'), null);
  assert.equal(filmStudy('01', 'es'), null);
});
