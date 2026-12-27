-- Optional, coarse cause on the existing event. No historical guesses or new retention policy.
ALTER TABLE mcp_audit_events ADD COLUMN IF NOT EXISTS diagnostic_code TEXT
  CHECK (diagnostic_code IS NULL OR (
    event_type = 'tool_call' AND outcome = 'failure' AND diagnostic_code IN (
      'input_shape', 'reference_type', 'reference_timing', 'reference_frame_rate', 'reference_size',
      'duration', 'resolution', 'framing', 'audio_toggle', 'audio_mood', 'audio_variant',
      'audio_voice', 'audio_text', 'price_lookup', 'model_constraints', 'model_selection'
    )
  ));
