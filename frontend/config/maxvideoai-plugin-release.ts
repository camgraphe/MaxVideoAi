// Pin the published public repository tag, independently of the next source candidate.
export const MAXVIDEOAI_PUBLIC_PLUGIN_VERSION = '0.3.10' as const;
export const MAXVIDEOAI_PUBLIC_PLUGIN_SOURCE_TAG =
  `v${MAXVIDEOAI_PUBLIC_PLUGIN_VERSION}` as const;

export const MAXVIDEOAI_CODEX_MARKETPLACE_ADD_COMMAND =
  `codex plugin marketplace add camgraphe/maxvideoai-plugin --ref ${MAXVIDEOAI_PUBLIC_PLUGIN_SOURCE_TAG}` as const;
export const MAXVIDEOAI_CODEX_PLUGIN_ADD_COMMAND =
  'codex plugin add maxvideoai@maxvideoai' as const;
