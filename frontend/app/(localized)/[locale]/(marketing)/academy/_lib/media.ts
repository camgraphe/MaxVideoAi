import { statSync } from 'node:fs';
import { join } from 'node:path';
import { locales, type AppLocale } from '@/i18n/locales';
import records from '@/content/academy/media.json';
import releases from '@/content/academy/published.json';

export type LessonMedia = {
  width: number;
  height: number;
  duration: number;
  chapters: number[];
  transcripts: Record<AppLocale, string[]>;
};

type Release = { edition: string; uploadedAt: string };
export type LessonVideo = LessonMedia & { directory: string; uploadedAt?: string; previewVersion?: string };
const files = ['film.mp4', ...locales.map(lang => `${lang}.vtt`)];

export function completeLessonMedia(record?: LessonMedia): record is LessonMedia {
  return Boolean(record && Number.isFinite(record.duration) && record.duration > 0 &&
    Number.isInteger(record.width) && record.width > 0 && Number.isInteger(record.height) && record.height > 0 &&
    Array.isArray(record.chapters) && record.chapters.length >= 5 && record.chapters[0] === 0 &&
    record.chapters.every((time, index) => Number.isFinite(time) && time < record.duration &&
      (!index || time > record.chapters[index - 1])) &&
    locales.every(locale => Array.isArray(record.transcripts?.[locale]) && record.transcripts[locale].length === record.chapters.length &&
      record.transcripts[locale].every(line => typeof line === 'string' && line.trim().length > 0)));
}

// A local preview is an explicit opt-in on a development server. Never infer
// publication from a file, today's date or the URL of the current deployment.
export function resolveLessonVideo(
  id: string, media: LessonMedia | undefined, release: Release | undefined,
  mode: string | undefined, development: boolean, localReady: () => boolean,
): LessonVideo | null {
  if (!/^\d{2}$/.test(id) || !completeLessonMedia(media)) return null;
  if (mode === 'local' && development && localReady()) {
    return { ...media, directory: `/academy-media/${id}` };
  }
  if (mode !== 'published' || !release || typeof release.edition !== 'string' || !/^[a-z0-9][a-z0-9-]{0,62}$/.test(release.edition)) return null;
  const uploaded = Date.parse(release.uploadedAt);
  if (!Number.isFinite(uploaded) || uploaded > Date.now() ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{3})?Z$/.test(release.uploadedAt)) return null;
  // Date.parse normalizes some invalid calendar dates such as February 30.
  if (new Date(uploaded).toISOString() !== release.uploadedAt.replace(/(T\d{2}:\d{2}:\d{2})Z$/, '$1.000Z')) return null;
  return {
    ...media, uploadedAt: release.uploadedAt,
    directory: `https://media.maxvideoai.com/academy-media/${release.edition}/${id}`,
  };
}

export function lessonVideo(id: string) {
  const version: string[] = [];
  const video = resolveLessonVideo(id, (records as Record<string, LessonMedia>)[id], (releases as Record<string, Release>)[id],
    process.env.ACADEMY_VIDEO_MODE, process.env.NODE_ENV === 'development', () => files.every(file => {
      const fileInfo = statSync(join(process.cwd(), 'public', 'academy-media', id, file), { throwIfNoEntry: false });
      if (!fileInfo?.isFile() || !fileInfo.size) return false;
      version.push(fileInfo.size.toString(36), Math.round(fileInfo.mtimeMs).toString(36));
      return true;
    }));
  // A local file may be recut under the same name while its guide is open.
  // Refresh picture and all tracks as one unit. Public releases use edition directories.
  return video && !video.uploadedAt ? { ...video, previewVersion: version.join('-') } : video;
}
