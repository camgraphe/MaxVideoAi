// Offline receipt matching only. No account impersonation, HTTP route or generation.
import { compareTakeUsage, type TakeUsageFields } from '../frontend/server/seedance-26/take-usage';
import { imageDirection, productionShot, referenceVariant } from '../frontend/server/seedance-26/production-references';
import { readLocalSelection } from '../frontend/server/seedance-26/review';
import { plannedShots, type Shot } from '../frontend/server/seedance-26/shot-list';
import { query } from '@/lib/db';

import { SEEDANCE_26_MODES } from '@/lib/seedance-model-variants';

type LaunchFilm = Shot & {
  mode: typeof SEEDANCE_26_MODES[number];
  durationSec: number;
  resolution: string;
  generateAudio: boolean;
};

function availableFilms(includeModes = false) {
  const selected = readLocalSelection() ?? plannedShots().filter(s =>
    s.category === 'launch' || (includeModes && (s.category === 'later' || s.category === 'page')));
  return selected.filter((s): s is LaunchFilm => SEEDANCE_26_MODES.some(mode => s.mode === mode) && !!s.resolution
    && !!s.durationSec && typeof s.generateAudio === 'boolean');
}

export function launchPreset(engineId: string, id: string, available: (engineId: string, mode: LaunchFilm['mode']) => boolean) {
  let films: LaunchFilm[];
  try { films = availableFilms(true); } catch { return null; }
  if (!id.startsWith('camgraph-26-')) return null;
  const film = productionShot(films.filter(item => item.engineId === engineId), id.slice('camgraph-26-'.length));
  if (!film || !available(engineId, film.mode)) return null;
  const { mode, prompt, durationSec, resolution, aspectRatio, generateAudio } = film;
  return { engineId, mode, snapshot: {
    schemaVersion: 1, surface: 'video', engineId, inputMode: mode, prompt,
    core: { durationSec, resolution, aspectRatio, audio: generateAudio }, refs: {},
  } };
}

// Read only finished originals belonging to this session. A match is a
// candidate for human review, never a permission to publish.
export async function listCamgraphFilms(owner: string, read = query, includeModes = false) {
  const films = availableFilms(includeModes);
  if (!films.length) return [];
  // Both entry points belong to the same brief. Preserve the actual mode for
  // receipt checks and distinguish still-only references from a source clip.
  const variants = films.flatMap(film => {
    const guided = referenceVariant(film);
    return guided ? [film, guided] : [film];
  });
  const candidates = await read<TakeUsageFields & { job_id: string; film_id: string; take_count: number; matched_mode: string }>(
    `WITH matches AS (
       SELECT j.job_id, f.id AS film_id, f.mode AS matched_mode,
              j.settings_snapshot->'byteplusInputVideoDurationSec' AS source_seconds,
              j.cost_breakdown_usd->'completion_tokens' AS completion_tokens,
              j.cost_breakdown_usd->>'model' AS accounting_model,
              j.cost_breakdown_usd->>'mode' AS accounting_mode,
              j.cost_breakdown_usd->>'byteplus_billing_input_type' AS billing_input,
              row_number() OVER (PARTITION BY f.id ORDER BY ready.delivered, j.created_at, j.job_id) AS take,
              count(*) OVER (PARTITION BY f.id)::int AS take_count
         FROM jsonb_to_recordset($2::jsonb) AS f(id text, engine text, prompt text, mode text, inputs int, free_images boolean, core jsonb)
         JOIN app_jobs j ON j.engine_id=f.engine AND j.prompt=f.prompt AND j.user_id=$1
         CROSS JOIN LATERAL (
           SELECT o.created_at AS delivered, to_jsonb(o)->'duration_sec' AS runtime,
                  to_jsonb(o)#>'{metadata,mediaFacts}' AS facts
             FROM job_outputs o WHERE o.job_id=j.job_id AND o.user_id=j.user_id
             AND o.kind='video' AND o.status='ready' AND j.video_url IN (o.url,o.storage_url)
            ORDER BY o.created_at LIMIT 1
         ) ready
         CROSS JOIN LATERAL (
           SELECT COALESCE(NULLIF(j.settings_snapshot#>>'{refs,imageUrl}',''),
                           NULLIF(j.settings_snapshot#>>'{refs,firstFrameUrl}','')) AS start_frame,
                  COALESCE(NULLIF(j.settings_snapshot#>>'{refs,endImageUrl}',''),
                           NULLIF(j.settings_snapshot#>>'{refs,lastFrameUrl}','')) AS end_frame,
                  CASE WHEN jsonb_typeof(j.settings_snapshot#>'{refs,referenceImages}')='array'
                       THEN j.settings_snapshot#>'{refs,referenceImages}' ELSE '[]'::jsonb END AS images
         ) refs
        WHERE j.provider='byteplus_modelark' AND j.status='completed' AND j.surface='video'
          AND NOT j.hidden AND NULLIF(j.video_url,'') IS NOT NULL AND ready.delivered IS NOT NULL
          AND j.settings_snapshot->>'inputMode'=f.mode
          AND (j.settings_snapshot->'core' @> f.core OR (
            f.mode='v2v' AND j.settings_snapshot->'core' @> (f.core - 'durationSec')
            AND ready.runtime=f.core->'durationSec' AND ready.facts->>'source'='probe'
            AND j.settings_snapshot#>>'{seedanceEditSource,outputDuration}'='source'
            AND j.settings_snapshot#>>'{seedanceEditSource,outputAspectRatio}'='source'
            AND j.settings_snapshot#>'{seedanceEditSource,pricingAspectRatio}'=f.core->'aspectRatio'
            AND j.settings_snapshot#>'{seedanceEditSource,durationSec}'=j.settings_snapshot->'byteplusInputVideoDurationSec'
            AND j.settings_snapshot#>'{seedanceEditSource,billedDurationSec}'=to_jsonb(j.duration_sec)
            AND j.settings_snapshot#>'{core,durationSec}'=to_jsonb(j.duration_sec)
            AND CASE WHEN jsonb_typeof(ready.facts->'durationSec')='number'
                      AND jsonb_typeof(j.settings_snapshot->'byteplusInputVideoDurationSec')='number' THEN
              ceil((j.settings_snapshot->>'byteplusInputVideoDurationSec')::numeric)=j.duration_sec
              AND round((ready.facts->>'durationSec')::numeric)=(f.core->>'durationSec')::numeric
              AND round((j.settings_snapshot->>'byteplusInputVideoDurationSec')::numeric)=(f.core->>'durationSec')::numeric
              AND abs((ready.facts->>'durationSec')::numeric-(j.settings_snapshot->>'byteplusInputVideoDurationSec')::numeric)<=0.1
              ELSE FALSE END
          ))
          AND (refs.start_frame IS NOT NULL) = (f.mode = 'i2v')
          AND (refs.end_frame IS NOT NULL) = (f.mode = 'i2v' AND f.inputs = 2)
          AND (f.mode <> 'i2v' OR f.inputs < 2 OR refs.end_frame <> refs.start_frame)
          AND CASE WHEN jsonb_typeof(j.settings_snapshot#>'{refs,videoUrls}')='array'
              THEN jsonb_array_length(j.settings_snapshot#>'{refs,videoUrls}') ELSE 0 END
              = CASE WHEN f.mode IN ('ref2v','v2v','extend') AND NOT f.free_images THEN 1 ELSE 0 END
          AND CASE WHEN f.free_images THEN
                jsonb_array_length(refs.images) BETWEEN 1 AND 2
                AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(refs.images) item
                                WHERE jsonb_typeof(item) <> 'string' OR btrim(item #>> '{}') = '')
                AND (refs.images->>0) IS DISTINCT FROM (refs.images->>1)
                AND NULLIF(j.settings_snapshot#>>'{refs,audioUrl}', '') IS NULL
                AND COALESCE(j.settings_snapshot#>'{refs,audioUrls}', '[]'::jsonb) IN ('[]'::jsonb, 'null'::jsonb)
              ELSE jsonb_array_length(refs.images) = CASE WHEN f.mode = 'ref2v' THEN f.inputs - 1 ELSE 0 END END
     )
     SELECT job_id, film_id, matched_mode, take_count, source_seconds, completion_tokens, accounting_model, accounting_mode, billing_input
       FROM matches
      WHERE take = 1 OR take > take_count - 5
      ORDER BY film_id, (take = 1) DESC, take DESC`,
    [owner, JSON.stringify(variants.map(({ id, engineId, mode, category, requires, prompt, durationSec, resolution, aspectRatio, generateAudio }) =>
      ({ id, engine: engineId, mode, inputs: requires.length, free_images: mode === 'ref2v' && category !== 'later', prompt, core: { durationSec, resolution, aspectRatio, audio: generateAudio } })))],
  );
  return films.map(film => {
    const rows = candidates.filter(row => row.film_id === film.id);
    const direction = imageDirection(film);
    return {
      ...film, direction,
      takeCount: rows[0]?.take_count ?? 0,
      referenceTakes: rows.filter(row => direction && row.matched_mode === 'ref2v').map(row => row.job_id),
      takes: rows.map(row => row.job_id),
      usageByJob: new Map(rows.map(row => [row.job_id, compareTakeUsage({ ...film, mode: row.matched_mode }, row)])),
    };
  });
}
