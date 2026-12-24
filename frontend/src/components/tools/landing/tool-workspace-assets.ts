/** Signed-out English workspaces, captured locally on 2026-12-23 (v3) and 2026-12-24 (v4). */
export const TOOL_WORKSPACE_CAPTURES = {
  'character-builder': '/assets/tools/redesign/character-builder-workspace-v3.webp',
  angle: '/assets/tools/redesign/angle-workspace-v3.webp',
  upscale: '/assets/tools/redesign/upscale-workspace-v3.webp',
  'background-removal': '/assets/tools/redesign/background-removal-workspace-v4.webp',
} as const;
export type MarketingToolId = keyof typeof TOOL_WORKSPACE_CAPTURES;
