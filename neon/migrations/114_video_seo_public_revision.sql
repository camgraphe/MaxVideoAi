-- Preserve the existing public day until the first real editorial change.
-- No default and no backfill. updated_at remains the admin concurrency token.
SET LOCAL lock_timeout = '1s';
SET LOCAL statement_timeout = '10s';

ALTER TABLE public.video_seo_pages
  ADD COLUMN IF NOT EXISTS public_updated_at timestamptz;

CREATE OR REPLACE FUNCTION public.track_video_seo_public_revision()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
BEGIN
  IF ROW(NEW.seo_status, NEW.seo_title, NEW.meta_description, NEW.h1,
         NEW.video_object_name, NEW.short_description, NEW.editorial_prompt_breakdown,
         NEW.target_keyword, NEW.intent, NEW.model_slug, NEW.examples_slug,
         NEW.canonical_slug, NEW.show_source_images, NEW.rollout_excluded)
     IS DISTINCT FROM
     ROW(OLD.seo_status, OLD.seo_title, OLD.meta_description, OLD.h1,
         OLD.video_object_name, OLD.short_description, OLD.editorial_prompt_breakdown,
         OLD.target_keyword, OLD.intent, OLD.model_slug, OLD.examples_slug,
         OLD.canonical_slug, OLD.show_source_images, OLD.rollout_excluded) THEN
    -- Direct editorial imports can update public copy outside the admin API.
    NEW.public_updated_at := CASE WHEN NEW.updated_at IS DISTINCT FROM OLD.updated_at
      THEN NEW.updated_at ELSE statement_timestamp() END;
  ELSE
    NEW.public_updated_at := COALESCE(OLD.public_updated_at, OLD.updated_at);
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE TRIGGER video_seo_public_revision
  BEFORE UPDATE ON public.video_seo_pages
  FOR EACH ROW EXECUTE FUNCTION public.track_video_seo_public_revision();
