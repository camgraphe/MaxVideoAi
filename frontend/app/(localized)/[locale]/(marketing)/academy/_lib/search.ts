import type { LessonCard } from './cards';

export function normalizeSearch(text: string) {
  return text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/(\d)[.,-](?=\d)/g, '$1_').replace(/[^a-z0-9_]+/g, ' ').trim();
}

export function searchLessons(lessons: LessonCard[], query: string, group: string, groups: Record<LessonCard['group'], string>) {
  const normalized = normalizeSearch(query);
  const number = /^\d{2}$/.test(normalized) && lessons.some(lesson => lesson.id === normalized);
  const tokens = normalized.split(' ').filter(Boolean);
  return lessons.filter(lesson => {
    if (group && group !== lesson.group) return false;
    if (number) return lesson.id === normalized;
    if (!tokens.length) return true;
    const haystack = normalizeSearch([lesson.id, groups[lesson.group], lesson.title, lesson.keywords, lesson.slug].join(' '));
    return tokens.every(token => haystack.includes(token));
  });
}
