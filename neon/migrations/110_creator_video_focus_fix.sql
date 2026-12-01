-- Extend the operation identity domain before enabling the Video Focus Fix profile.
ALTER TABLE creator_operations
  DROP CONSTRAINT creator_operations_tool_id_check,
  ADD CONSTRAINT creator_operations_tool_id_check
    CHECK (tool_id IN ('lip-sync', 'product-photo-editor', 'product-video-editor', 'motion-transfer', 'video-focus-fix'));
