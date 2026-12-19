import type { LessonCard } from './cards';

export function normalizeSearch(text: string) {
  return text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/(\d)[.,-](?=\d)/g, '$1_').replace(/[^a-z0-9_]+/g, ' ')
    .replace(/\bhappy wan\b/g, 'happywan').replace(/\bmagi2\b/g, 'magi 2').trim();
}

export function searchLessons(lessons: LessonCard[], query: string, group: string, groups: Record<LessonCard['group'], string>) {
  const normalized = normalizeSearch(query);
  const number = /^\d{2}$/.test(normalized) && lessons.some(lesson => lesson.id === normalized);
  const tokens = normalized.split(' ').filter(Boolean);
  const wholeWords = tokens.length > 1 && tokens.some(word => word.length <= 3);
  const matches = lessons.filter(lesson => {
    if (group && group !== lesson.group) return false;
    if (number) return lesson.id === normalized;
    if (!tokens.length) return true;
    const haystack = normalizeSearch([lesson.id, groups[lesson.group], lesson.shortTitle, lesson.title, lesson.keywords, ...lesson.aliases, lesson.slug].join(' '));
    // Match “sin” in “sin sonido” as its own word, never as the start of “sincronizar”.
    const words = wholeWords ? haystack.split(' ') : [];
    return tokens.every(token => wholeWords && token.length <= 3 ? words.includes(token) : haystack.includes(token));
  });
  // An exact task or alias takes precedence over words scattered across several controls.
  // Keep the editorial order when the user is browsing a topic.
  if (!normalized || matches.length < 2) return matches;
  const rank = (card: LessonCard) => {
    const title = normalizeSearch(card.shortTitle);
    const aliases = card.aliases.map(normalizeSearch);
    if (title === normalized || aliases.includes(normalized)) return 3;
    if (title.includes(normalized) || normalizeSearch(card.title).includes(normalized)) return 2;
    return aliases.some(alias => alias.includes(normalized)) ? 1 : 0;
  };
  return matches.map(card => ({ card, score: rank(card) }))
    .sort((a, b) => b.score - a.score).map(row => row.card);
}

/** One localized, publishable answer. Only IDs are needed to reuse the existing cards. */
export type DirectoryQuestion = { question: string; answer: string; ids: string[] };
type Groups = Record<LessonCard['group'], string>;
type DirectoryResult = { lessons: LessonCard[]; question?: DirectoryQuestion; suggested?: boolean };

// Keep the literal product search above, including model numbers. Relax only
// phrases that would otherwise return an empty shelf. Nothing leaves the page.
const filler = new Set((
  'how who what when where which can would should want need have does the this that with an and for from into you your my do on of in a is it to like them out ' +
  'comment ou puis que quel quelle je peux veux voudrais dans sur mon ma mes le la les des de du l un une pour par avec en au aux d a et est pourquoi ' +
  'como donde puedo tengo quiero que mi mis me del para una al los las el con por se su ' +
  'ai ia maxvideoai'
).split(' '));

function terms(input: string) {
  const words = normalizeSearch(input)
    .replace(/\b(three|trois|tres) (?=min(?:ute|uto)?s?\b)/g, '3 ')
    .split(' ');
  return [...new Set(words.filter(word => (word.length > 1 || /\d/.test(word)) && !filler.has(word)))];
}

function matchQuestion(questions: DirectoryQuestion[], input: string) {
  const full = normalizeSearch(input);
  const exact = questions.find(q => normalizeSearch(q.question) === full);
  if (exact) return exact;
  const tokens = terms(input);
  if (tokens.length < 2) return;
  const possible = questions.filter(q => {
    const words = terms(q.question);
    return tokens.length * 2 >= words.length && tokens.every(token => words.includes(token));
  });
  if (possible.length === 1) return possible[0];
}

function suggest(cards: LessonCard[], input: string, groups: Groups) {
  const tokens = terms(input);
  if (tokens.length < 2 || tokens.length > 32) return [];
  const indexed = cards.map(card => ({
    card,
    title: new Set(terms(card.title + ' ' + card.shortTitle)),
    words: new Set(terms([card.title, card.shortTitle, card.keywords, ...card.aliases, groups[card.group], card.slug].join(' '))),
  }));
  const weights = tokens.map(token => {
    const n = indexed.filter(row => row.words.has(token)).length;
    return Math.log2((cards.length + 1) / (n + 1)) + 1;
  });
  const ranked = indexed.flatMap(({ card, words, title }) => {
    let count = 0, score = 0;
    for (const [index, token] of tokens.entries()) {
      if (words.has(token)) {
        count++;
        score += weights[index] * (title.has(token) ? 1.5 : 1);
      } else if (/\d/.test(token)) {
        // Never suggest a different version, resolution or duration.
        return [];
      }
    }
    // Require at least three shared terms before dropping an unmatched word.
    const useful = count === tokens.length || (count >= 3 && count * 2 >= tokens.length);
    return useful ? [{ card, score }] : [];
  }).sort((a, b) => b.score - a.score);
  const minimum = (ranked[0]?.score ?? 0) * 0.65;
  return ranked.slice(0, 4).filter(row => row.score >= minimum).map(row => row.card);
}

export function findLessons(
  cards: LessonCard[], query: string, group: string, groups: Groups, questions: DirectoryQuestion[],
): DirectoryResult {
  const question = !group && query.trim() ? matchQuestion(questions, query) : undefined;
  if (question) {
    const lessons = question.ids.flatMap(id => cards.find(item => item.id === id) ?? []);
    if (lessons.length === question.ids.length) return { lessons, question };
  }
  const exact = searchLessons(cards, query, group, groups);
  if (exact.length || !query.trim()) return { lessons: exact };
  const lessons = suggest(cards.filter(card => !group || card.group === group), query, groups);
  return { lessons, suggested: lessons.length > 0 };
}
