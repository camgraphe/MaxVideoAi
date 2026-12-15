// Offline only. Produces a reviewable, atomic SQL transaction on stdout.
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import batch from './watch-prompts-2026-12-15.json';

const fields = ['seo_title', 'h1', 'meta_description', 'editorial_prompt_breakdown'] as const;
type Copy = Partial<Record<typeof fields[number], string>> & { seo_title: string };
export const edits: readonly { slug: string; model: string; before: Copy; after: Copy }[] = batch;
const tag = '$watch_prompts$';
function literal(value?: string) {
  if (typeof value !== 'string' || value.includes(tag) || value.includes('\0')) throw Error('Invalid value');
  return "'" + value.replaceAll("'", "''") + "'";
}

export function watchPromptSql(direction: 'forward' | 'reverse') {
  if (edits.length !== 36 || new Set(edits.map(e => e.slug)).size !== edits.length) throw Error('Unexpected inventory');
  const statements = edits.map(({ slug, model, before, after }) => {
    const [from, to] = direction === 'forward' ? [before, after] : [after, before];
    const changed = fields.filter(f => f in from && f in to && from[f] !== to[f]);
    if (!slug || !model || !changed.includes('seo_title') || [from, to].some(row => Object.keys(row).length !== changed.length)) {
      throw Error('Invalid field selection for ' + slug);
    }
    const assignments = changed.map(f => f + ' = ' + literal(to[f]));
    const guards = changed.map(f => f + ' IS NOT DISTINCT FROM ' + literal(from[f]));
    return [
      '  UPDATE public.video_seo_pages',
      '  SET ' + assignments.join(', ') + ', updated_at = clock_timestamp(), updated_by = NULL',
      '  WHERE canonical_slug = ' + literal(slug) + ' AND model_slug = ' + literal(model),
      "    AND seo_status = 'approved' AND rollout_excluded IS FALSE",
      '    AND ' + guards.join(' AND ') + ';',
      "  IF NOT FOUND THEN RAISE EXCEPTION 'Stale editorial entry for %', " + literal(slug) + '; END IF;',
    ].join('\n');
  });
  return [
    'BEGIN;', "SET LOCAL lock_timeout = '3s';", "SET LOCAL statement_timeout = '30s';",
    'SET LOCAL standard_conforming_strings = on;', 'DO ' + tag, 'BEGIN', ...statements,
    'END;', tag + ';', 'COMMIT;', '',
  ].join('\n');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const request = process.argv[2];
  if (request === '--forward' || request === '--reverse') {
    process.stdout.write(watchPromptSql(request === '--forward' ? 'forward' : 'reverse'));
  } else {
    console.error('Offline preview only. Use --forward or --reverse to print SQL for review.');
    process.exitCode = 1;
  }
}
