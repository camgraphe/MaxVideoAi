import type { DisposablePostgres } from './disposable-postgres';

/** Apply the scoped selector to a paid-generation fixture without changing unrelated rules. */
export async function insertAudioEnginePrice(pg: DisposablePostgres) {
  await pg.pool.query(`INSERT INTO app_pricing_rules(id,engine_id,margin_percent,margin_flat_cents,
      surcharge_audio_percent,surcharge_upscale_percent,currency,compatibility_profile,effective_from)
      VALUES ('admin-audio-generation','audio-generation',2,0,0,0,'USD','audio-tripled-rounded',clock_timestamp())`);
}
