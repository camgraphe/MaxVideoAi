// Counts are cumulative, like the set of connected accounts.
export function mcpQuoteOriginNotices(studio: number, toolbox: number, unknown: number, mobile: number): string[] {
  return studio + toolbox + unknown + mobile > 0 ? [
    `Seuls les devis MCP via OAuth sont retenus. Devis exclus avant la fin de période · Studio ${studio} · Outils ${toolbox} · App ${mobile} · Origine inconnue ${unknown}.`,
  ] : [];
}
