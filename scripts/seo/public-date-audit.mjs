import { createRequire } from 'node:module';
const { editorialDay } = createRequire(import.meta.url)('../../frontend/lib/seo/iso-date.ts');

// The sitemap index owns file dates. Two video maps intentionally cover the
// same canonical pages, one carrying additional video metadata.
export function sitemapDateAudit(errors) {
  const files = new Map(), pages = new Map();
  const issue = (url, error) => errors.push({ url, error });

  function record(file, kind, entries) {
    const seen = new Set();
    let latest, dated = 0;
    for (const { url, lastmod, publication } of entries) {
      if (seen.has(url)) issue(url, 'duplicate-sitemap-loc');
      seen.add(url);
      const day = editorialDay(lastmod);
      if (!day) issue(url, lastmod ? 'invalid-lastmod' : 'missing-lastmod');
      else {
        dated++;
        if (!latest || latest < day) latest = day;
      }
      if (kind === 'sitemapindex') {
        files.set(url, day);
        continue;
      }
      const previous = pages.get(url);
      const videoFile = file.endsWith('/sitemap-video.xml');
      const watchFile = file.endsWith('/sitemap-video-pages.xml');
      if (previous && !(videoFile && previous.watchFile || watchFile && previous.videoFile)) {
        issue(url, 'duplicate-sitemap-url');
      }
      if (previous && previous.day !== day) issue(url, 'disagreeing-video-lastmod');
      if (videoFile && (!editorialDay(publication) || editorialDay(publication) > day)) issue(url, 'invalid-video-publication');
      pages.set(url, {
        day, videoFile: videoFile || previous?.videoFile, watchFile: watchFile || previous?.watchFile,
        publication: publication || previous?.publication,
      });
    }
    if (files.get(file) && latest > files.get(file)) issue(file, 'index-older-than-child');
    return { dated, latest, indexDay: files.get(file) };
  }

  function checkPage(page) {
    const entry = pages.get(page.url);
    const dates = page.dates;
    if (!entry || !dates) return;
    if (entry.videoFile || entry.watchFile) {
      if (!(entry.videoFile && entry.watchFile)) issue(page.url, 'missing-video-counterpart');
      if (!entry.publication || Date.parse(entry.publication) !== Date.parse(dates.upload)) {
        issue(page.url, 'upload-date-mismatch');
      }
    }
    const path = new URL(page.url).pathname;
    const required = /^\/(?:(?:fr|es)\/)?(?:ai-video-engines|comparatif|comparativa|examples|galerie|galeria|models|modeles|modelos|blog|docs|academy|benchmarks|workflows|tools|outils|herramientas|video)(?:\/|$)/.test(path);
    if (required && !dates.modified.length) issue(page.url, 'missing-page-revision');
    if (dates.modified.some(value => !editorialDay(value) || editorialDay(value) !== entry.day)) {
      issue(page.url, 'page-lastmod-mismatch');
    }
    if (dates.published.some(value => !editorialDay(value) || editorialDay(value) > entry.day)
        || new Set(dates.published.map(editorialDay)).size > 1) issue(page.url, 'publication-date-mismatch');
    if (dates.modified.length && !dates.times.some(value => editorialDay(value) === entry.day)) {
      issue(page.url, 'missing-visible-revision');
    }
    page.lastmod = entry.day;
  }
  return { record, checkPage };
}

export function inspectDates(document, schemas) {
  const modified = new Set(), published = new Set();
  let upload;
  const types = new Set();
  const inspect = (node) => {
    if (Array.isArray(node)) return node.forEach(inspect);
    if (!node || typeof node !== 'object') return;
    if (node['@graph']) inspect(node['@graph']);
    const type = node['@type'];
    if (typeof type === 'string') types.add(type);
    if (type === 'VideoObject') upload = node.uploadDate;
    if (['WebPage','CollectionPage','Article','TechArticle','BlogPosting','Blog'].includes(type)) {
      if ('dateModified' in node) modified.add(node.dateModified);
      if ('datePublished' in node) published.add(node.datePublished);
    }
    if (node.mainEntity?.['@type'] === 'Article') inspect(node.mainEntity);
    if (node.mainEntityOfPage?.['@type'] === 'CollectionPage') inspect(node.mainEntityOfPage);
  };
  schemas.forEach(inspect);
  for (const meta of document.querySelectorAll('meta[property],meta[name]')) {
    const key = meta.getAttribute('property') || meta.name;
    if (['article:modified_time','last-modified','og:updated_time'].includes(key)) modified.add(meta.content);
    if (key === 'article:published_time') published.add(meta.content);
  }
  // Prefer the dedicated byline over price snapshots, score dates and offer deadlines.
  const labelled = [...document.querySelectorAll('[data-page-update] time[datetime]')];
  // A completed React stream sends a hidden segment followed by a boundary
  // replacement instruction. Count it only when delivery is confirmed in HTML.
  let segments;
  function completedSegments() {
    if (segments) return segments;
    segments = new Set();
    for (const script of document.querySelectorAll('script:not([src]):not([type])')) {
      for (const [,boundary,segment] of script.textContent.matchAll(/\$RC\("(B:[0-9a-f]+)","(S:[0-9a-f]+)"/g)) {
        if (document.getElementById(boundary)?.tagName === 'TEMPLATE') segments.add(segment);
      }
    }
    return segments;
  }
  function visible(node) {
    if (!node.textContent.trim() || node.closest('template, [aria-hidden=true]')) return false;
    for (let parent = node.closest('[hidden]'); parent; parent = parent.parentElement?.closest('[hidden]')) {
      if (!completedSegments().has(parent.id)) return false;
    }
    return true;
  }
  const times = (labelled.length ? labelled : [...document.querySelectorAll('time[datetime]')])
    .filter(visible)
    .map(node => node.getAttribute('datetime'));
  return { modified: [...modified], published: [...published], upload, types: [...types], times };
}
