import assert from 'node:assert/strict';
import test from 'node:test';
import { locales, type AppLocale } from '../frontend/i18n/locales';
import { academyLessons } from '../frontend/lib/academy/catalog';
import { academyQuestions } from '../frontend/lib/academy/questions';
import { academyCopy } from '../frontend/lib/academy/copy';
import { lessonCard } from '../frontend/app/(localized)/[locale]/(marketing)/academy/_lib/cards';
import { findLessons } from '../frontend/app/(localized)/[locale]/(marketing)/academy/_lib/search';

function directory(locale: AppLocale) {
  const lessons = academyLessons(locale);
  const cards = lessons.map(lessonCard);
  const questions = academyQuestions(locale, lessons).map(({ question, answer, path }) => ({
    question, answer, ids: path.map(lesson => lesson.id),
  }));
  const search = (query: string, group = '') =>
    findLessons(cards, query, group, academyCopy[locale].groups, questions);
  return { search, questions, cards };
}

for (const locale of locales) {
  test(locale + ' directory questions return the published answer and its complete reading order', () => {
    const { questions, search } = directory(locale);
    for (const q of questions) {
      const result = search(q.question.toUpperCase().replace(/[¿?]/g, ''));
      assert.equal(result.question?.answer, q.answer);
      assert.deepEqual(result.lessons.map(card => card.id), q.ids);
    }
    const route = questions.find(row => row.ids.includes('35') && row.ids.includes('16'))!;
    const scoped = search(route.question, 'video');
    assert.ok(!scoped.question);
    assert.ok(scoped.lessons.every(item => item.group === 'video'));
  });

  test(locale + ' each everyday question finds its own lesson, without an extra title or article', () => {
    const { search } = directory(locale);
    for (const lesson of academyLessons(locale)) {
      assert.ok(lesson.searchQuestion && lesson.searchQuestion.length < 130);
      const result = search(lesson.searchQuestion);
      assert.ok(result.lessons.some(item => item.id === lesson.id), lesson.searchQuestion);
    }
  });

  test(locale + ' short queries honor product controls, versions, lesson numbers and missing results', () => {
    const { search, cards } = directory(locale);
    assert.deepEqual(search('').lessons, cards);
    assert.deepEqual(search('#07').lessons.map(item => item.id), ['07']);
    assert.ok(search('Seedance 2,6').lessons.some(item => item.id === '10'));
    assert.ok(search('Use prompt').lessons.some(item => item.id === '31'));
    assert.ok(!search('2.6').lessons.some(item => item.id === '26'));
    for (const unknown of ['Seedance 9.99 Flash', 'not-a-real-lesson-zz', 'MaxVideoAI xylophone', 'refund invoice VAT',
      'keep video private', 'pourquoi mon compte est bloqué']) {
      assert.deepEqual(search(unknown).lessons, [], unknown);
    }
    // A cross-topic question should disappear as a whole if the directory loses any prerequisite.
    const route = academyQuestions(locale, academyLessons(locale)).find(row => row.path.length > 1)!;
    const visible = cards.filter(item => item.id !== route.path[0].id);
    const result = findLessons(visible, route.question, '', academyCopy[locale].groups, [
      { question: route.question, answer: route.answer, ids: route.path.map(item => item.id) },
    ]);
    assert.ok(!result.question);
    assert.ok(result.lessons.every(item => visible.includes(item)));
  });
}

test('descriptive searches can suggest a few relevant lessons, including the example in the question', () => {
  const prompts = [
    ['en', 'How do I keep a transparent background for my video?', '19'],
    ['fr', 'Je voudrais une vidéo avec ma photo comme première image', '10'],
    ['es', '¿Cómo descargo un archivo de subtítulos en SRT?', '22'],
    ['es', 'vídeo sin sonido', '14'],
  ] as const;
  for (const [locale, query, id] of prompts) {
    const result = directory(locale).search(query);
    assert.ok(result.lessons.length <= 4 && result.lessons.some(item => item.id === id), query);
  }
  assert.equal(directory('fr').search('garder le meme personnage').question?.ids.join(), '23,24,34');
});

test('common workflow names lead to the closest task across all languages', () => {
  for (const locale of locales) {
    for (const [query, expected] of [['image to video', '10'], ['image to video AI', '10'],
      ['video to video', '17'], ['ai video extender', '16']]) {
      const { search, cards } = directory(locale);
      assert.equal(search(query).lessons[0]?.id, expected, locale + ' ' + query);
      assert.deepEqual(search('').lessons, cards);
    }
  }
  assert.equal(directory('fr').search('transformer votre video').lessons[0]?.id, '17');
  assert.equal(directory('fr').search('transformer une image en video').lessons[0]?.id, '10');
});

test('the short heading and conversational terms resolve to the task, with number constraints intact', () => {
  for (const locale of locales) {
    const { search, cards } = directory(locale);
    for (const card of cards) {
      assert.ok(search(card.shortTitle).lessons.some(item => item.id === card.id), card.shortTitle);
    }
  }
  assert.equal(directory('fr').search('Combien de plans pour 3 minutes ?').lessons[0]?.id, '48');
  assert.equal(directory('fr').search('Combien de plans pour 37 minutes ?').question, undefined);
  assert.equal(directory('es').search('¿Necesito un prompt para Milo?').lessons[0]?.id, '32');
  assert.equal(directory('en').search('How do I edit an existing video?').lessons[0]?.id, '17');
});

test('viewers can find the specific lesson by its localized title or what they remember seeing', () => {
  for (const locale of locales) {
    const { search } = directory(locale);
    const references = {
      en: ['reference images', 'video as a reference'],
      es: ['imágenes de referencia', 'vídeo de referencia'],
      fr: ['images de référence', 'vidéo de référence'],
    }[locale];
    assert.equal(search(references[0]).lessons[0]?.id, '12');
    assert.equal(search(references[1]).lessons[0]?.id, '13');
    assert.equal(search('Every Floor').lessons[0]?.id, '12');
    assert.equal(search('Eclipse').lessons[0]?.id, '39');
    assert.equal(search('The Last Pair').lessons[0]?.id, '32');
    assert.equal(search('Keep It Down').lessons[0]?.id, '47');
    assert.deepEqual(search('FIZZ').lessons.map(item => item.id).sort(), ['13', '28', '35']);
    assert.deepEqual(search('FIZZ', 'audio').lessons.map(item => item.id), ['28']);
  }
  assert.equal(directory('fr').search('modifier une partie d’une vidéo avec l’IA').lessons[0]?.id, '17');
  assert.equal(directory('en').search('How to Edit Part of a Video with AI').lessons[0]?.id, '17');
  assert.equal(directory('es').search('planeta en la mano').lessons[0]?.id, '17');
});

test('everyday searches distinguish planning, making a shot and recovering a missing result', () => {
  const cases = [
    ['02', 'Quel modèle choisir pour mon film ?', 'Which model to pick for a film?', 'Qué modelo elegir para mi película'],
    ['10', 'Faire bouger ma photo', 'Make my photo move', 'Hacer que mi foto se mueva'],
    ['31', 'Je ne sais pas écrire un prompt', "I don't know how to write a prompt", 'No sé escribir un prompt'],
    ['32', 'J’ai juste une idée de film', 'I only have a film idea', 'Solo tengo una idea para un vídeo'],
    ['35', 'Assembler deux clips', 'How do I join two clips?', 'Unir dos vídeos'],
    ['35', 'Comment enlever deux secondes au début du deuxième plan ?', 'Trim the second shot', 'Recortar el segundo plano'],
    ['37', 'Animer une photo dans ChatGPT', 'Animate a photo in ChatGPT', 'Animar una foto en ChatGPT'],
    ['39', 'Faire une vidéo avec Codex', 'Make a video with Codex', 'Hacer un vídeo con Codex'],
    ['40', 'Où est ma vidéo dans ChatGPT ?', 'Where is my video in ChatGPT?', '¿Dónde está mi vídeo en ChatGPT?'],
    ['40', 'J’ai validé mais le chat s’est bloqué', 'I approved and the chat froze', 'Aprobé y el chat se bloqueó'],
    ['41', 'Ajouter de l’argent au portefeuille', 'Add money to my wallet', 'Añadir dinero al monedero'],
    ['43', 'Je peux générer un clip avec mes crédits Milo ?', 'Generate a clip with Milo credits', 'Generar un clip con créditos de Milo'],
    ['45', 'Recharge non reçue', 'I paid but my balance didn’t change', 'No veo mi recarga'],
  ];
  for (const [id, fr, en, es] of cases) {
    for (const locale of locales) {
      const { search, cards } = directory(locale);
      if (!cards.some(card => card.id === id)) continue;
      const query = { fr, en, es }[locale];
      assert.equal(search(query).lessons[0]?.id, id, query);
    }
  }
});
