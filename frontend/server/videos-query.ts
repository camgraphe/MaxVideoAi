/** Shared playable-source/deletion gate for gallery and direct SEO watch readers. */
export const PUBLIC_VIDEO_SOURCE_ELIGIBILITY = `status='completed' AND COALESCE(surface,'video')='video'
  AND NULLIF(BTRIM(video_url),'') IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM job_outputs removed WHERE removed.job_id=app_jobs.job_id
    AND removed.kind='video' AND removed.status='deleted' AND COALESCE(removed.url,removed.storage_url)=app_jobs.video_url)
  AND NOT EXISTS (SELECT 1 FROM media_assets removed WHERE removed.user_id=app_jobs.user_id
    AND removed.url=app_jobs.video_url AND (removed.deleted_at IS NOT NULL OR removed.status='deleted'))`;

export const imageThumbFallbackSelect = (jobAlias: string) => `
             SELECT COALESCE(NULLIF(jo.thumb_url, ''), NULLIF(jo.url, ''), NULLIF(jo.storage_url, ''))
               FROM job_outputs jo
              WHERE jo.job_id = ${jobAlias}.job_id
                AND jo.kind = 'image'
              ORDER BY jo.created_at ASC
              LIMIT 1
`;

export const videoOutputDimensionSelect = (jobAlias: string, column: 'width' | 'height') =>
  `SELECT COALESCE((to_jsonb(${jobAlias})->>'marketing_output_${column}')::integer, (SELECT jo.${column} FROM job_outputs jo WHERE jo.job_id = ${jobAlias}.job_id AND jo.kind = 'video' AND jo.status <> 'deleted' AND jo.width IS NOT NULL AND jo.height IS NOT NULL ORDER BY jo.position ASC, jo.created_at ASC LIMIT 1))`;

export const BASE_SELECT = `
  SELECT job_id, user_id, engine_id, engine_label, duration_sec, prompt,
         COALESCE(NULLIF(thumb_url, ''), (${imageThumbFallbackSelect('app_jobs')})) AS thumb_url,
         video_url,
         to_jsonb(app_jobs)->>'preview_video_url' AS preview_video_url,
         to_jsonb(app_jobs)->'marketing_hover_preview' AS marketing_hover_preview,
         to_jsonb(app_jobs)->'keyframe_urls' AS keyframe_urls,
         aspect_ratio, (${videoOutputDimensionSelect('app_jobs', 'width')}) AS output_width, (${videoOutputDimensionSelect('app_jobs', 'height')}) AS output_height,
         has_audio, can_upscale, created_at, visibility, indexable, featured, featured_order,
         final_price_cents, currency, pricing_snapshot,
         (to_jsonb(app_jobs)->'settings_snapshot') #>> '{core,resolution}' AS requested_resolution,
         (to_jsonb(app_jobs)->'settings_snapshot')->>'inputMode' AS generation_mode,
         COALESCE((to_jsonb(app_jobs)->'settings_snapshot')->>'operation',
           to_jsonb(app_jobs)->>'marketing_recreation_operation') AS generation_operation
  FROM app_jobs
`;

/** Only the single-video reuse reader needs the complete independent recipe. */
export const BASE_SELECT_FOR_REUSE = BASE_SELECT.replace(
  'FROM app_jobs',
  ", to_jsonb(app_jobs)->'marketing_recreation_snapshot' AS recreation_snapshot FROM app_jobs",
);

export const BASE_SELECT_WITH_SETTINGS = `
  SELECT job_id, user_id, engine_id, engine_label, duration_sec, prompt,
         COALESCE(NULLIF(thumb_url, ''), (${imageThumbFallbackSelect('app_jobs')})) AS thumb_url,
         video_url, to_jsonb(app_jobs)->'marketing_recreation_snapshot' AS recreation_snapshot,
         to_jsonb(app_jobs)->>'preview_video_url' AS preview_video_url,
         to_jsonb(app_jobs)->'marketing_hover_preview' AS marketing_hover_preview,
         to_jsonb(app_jobs)->'keyframe_urls' AS keyframe_urls,
         aspect_ratio, (${videoOutputDimensionSelect('app_jobs', 'width')}) AS output_width, (${videoOutputDimensionSelect('app_jobs', 'height')}) AS output_height,
         has_audio, can_upscale, created_at, visibility, indexable, featured, featured_order,
         final_price_cents, currency, settings_snapshot,
         (to_jsonb(app_jobs)->'settings_snapshot') #>> '{core,resolution}' AS requested_resolution,
         (to_jsonb(app_jobs)->'settings_snapshot')->>'inputMode' AS generation_mode,
         COALESCE((to_jsonb(app_jobs)->'settings_snapshot')->>'operation',
           to_jsonb(app_jobs)->>'marketing_recreation_operation') AS generation_operation
  FROM app_jobs
`;
