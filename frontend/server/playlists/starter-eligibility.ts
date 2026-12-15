// Used by the public shelf, its admin preview and quick placement with app_jobs j.
// Older creations have no output records. An explicit withdrawal always wins.
const starterSource = "CASE WHEN j.surface = 'audio' THEN j.audio_url ELSE j.thumb_url END";
export const STARTER_SOURCE_AVAILABLE_SQL = `j.status IN ('completed','succeeded','success')
  AND NOT EXISTS (
    SELECT 1 FROM job_outputs o WHERE o.job_id = j.job_id AND o.kind = j.surface
      AND (o.status IS DISTINCT FROM 'ready' OR o.user_id IS DISTINCT FROM j.user_id)
      AND (${starterSource}) IN (o.url, o.storage_url, o.thumb_url)
  )
  AND NOT EXISTS (
    SELECT 1 FROM media_assets a WHERE a.user_id = j.user_id AND a.url = (${starterSource})
      AND (a.deleted_at IS NOT NULL OR a.status = 'deleted')
  )`;
