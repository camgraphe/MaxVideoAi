import assert from 'node:assert/strict';
import test from 'node:test';
import * as React from 'react';
import { academyLessons } from '../frontend/lib/academy/catalog';
import { AcademyIndex } from '../frontend/app/(localized)/[locale]/(marketing)/academy/_components/AcademyIndex.client';
import { lessonCard } from '../frontend/app/(localized)/[locale]/(marketing)/academy/_lib/cards';
import { mountPublicMedia } from './helpers/public-media-dom';

test('jumping to questions and traversing history preserves the filtered list above the anchor', async () => {
  const lessons = academyLessons('fr').map(lessonCard);
  const index = await mountPublicMedia(React.createElement('div'));
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'self');
  try {
    const { window } = index.dom;
    Object.defineProperty(globalThis, 'self', { configurable: true, value: window });
    window.HTMLElement.prototype.scrollIntoView = () => {};
    const section = window.document.createElement('section');
    section.id = 'questions';
    let jumps = 0;
    section.scrollIntoView = () => { jumps += 1; };
    window.document.body.append(section);
    window.history.replaceState(null, '', '/fr/academy#questions');
    await index.render(React.createElement(AcademyIndex, {
      locale: 'fr', lessons, featuredId: '12', questionsLabel: 'Questions fréquentes',
    }));
    const audio = index.container.querySelector<HTMLAnchorElement>('.academy-topics [href="#audio"]')!;
    const jump = index.container.querySelector<HTMLAnchorElement>('.academy-jump')!;
    const cards = () => Array.from(index.container.querySelectorAll('.academy-card'), card => card.getAttribute('href'));
    const transition = async (hash: string, event: 'hashchange' | 'popstate') => {
      await React.act(async () => {
        window.history.replaceState(null, '', hash);
        window.dispatchEvent(new window.Event(event));
      });
    };
    assert.equal(jumps, 1, 'Restore the anchor on a direct load or reload');
    assert.equal(cards().length, lessons.length);
    await React.act(async () => audio.click());
    const filtered = cards();
    assert.equal(filtered.length, lessons.filter(item => item.group === 'audio').length);
    assert.equal(jump.hash, '#questions');
    await transition(jump.hash, 'hashchange');
    assert.deepEqual(cards(), filtered);
    await transition('#audio', 'popstate');
    await transition(jump.hash, 'popstate');
    assert.deepEqual(cards(), filtered);
    assert.equal(jumps, 3);
    assert.equal(audio.getAttribute('aria-current'), 'true');
    await transition('/academy', 'popstate');
    assert.equal(cards().length, lessons.length);
  } finally {
    await index.cleanup();
    if (previous) Object.defineProperty(globalThis, 'self', previous);
    else Reflect.deleteProperty(globalThis, 'self');
  }
});

test('a direct answer URL unfolds its own answer without changing topics', async () => {
  const lessons = academyLessons('fr').map(lessonCard);
  const f = await mountPublicMedia(React.createElement('div'));
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'self');
  try {
    const { window } = f.dom;
    Object.defineProperty(globalThis, 'self', { configurable: true, value: window });
    window.HTMLElement.prototype.scrollIntoView = () => undefined;
    window.history.replaceState(null, '', '/fr/academy#answer-three-minutes');
    await f.render(React.createElement('div', null,
      React.createElement(AcademyIndex, { lessons, locale: 'fr', featuredId: '12' }),
      React.createElement('section', { id: 'questions' },
        React.createElement('details', { id: 'answer-three-minutes' }),
        React.createElement('details', { id: 'answer-trim-clip' }))));
    assert.ok(f.container.querySelector('#answer-three-minutes[open]'));
    assert.equal(f.container.querySelector('#answer-trim-clip[open]'), null);
    assert.equal(f.container.querySelectorAll('.academy-card').length, lessons.length);
  } finally {
    if (previous) Object.defineProperty(globalThis, 'self', previous);
    else Reflect.deleteProperty(globalThis, 'self');
    await f.cleanup();
  }
});
