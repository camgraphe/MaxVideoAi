-- Fixed price, independent from the existing per-second video tariff.
-- Re-running the migration must preserve subsequent operator changes.
INSERT INTO app_billing_products
  (product_key, surface, label, currency, unit_kind, unit_price_cents, active, metadata)
VALUES
  ('background-removal-image-v3', 'background-removal', 'Image background removal', 'USD', 'image', 5, TRUE,
   '{"seeded":true,"tool":"background-removal","engineId":"bria-image-background-removal-v3","mediaType":"image"}'::jsonb)
ON CONFLICT (product_key) DO NOTHING;
