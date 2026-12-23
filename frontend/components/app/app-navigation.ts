import { FEATURES } from '@/content/feature-flags';
import { getReleasedCreatorToolIds, type CreatorToolId } from '@/lib/toolbox/creator-availability';
import type { AppGlyphName } from './AppGlyph';

type NavItemDefinition = {
  id: string;
  label: string;
  icon: string;
  href: string;
  badge?: string | null;
  badgeKey?: string | null;
};

export const NAV_ITEMS: readonly NavItemDefinition[] = [
  { id: 'generate', label: 'Generate Video', badge: null, icon: 'generate', href: '/app' },
  { id: 'generate-image', label: 'Generate Image', badge: null, icon: 'generate-image', href: '/app/image' },
  { id: 'generate-audio', label: 'Generate Audio', badge: null, icon: 'generate-audio', href: '/app/audio' },
  ...(FEATURES.workflows.toolsSection
    ? [{ id: 'tools', label: 'Tools', badge: null, icon: 'tools', href: '/app/tools' }]
    : []),
  ...(FEATURES.studio.maxVideoAiEditor ? [{ id: 'studio', label: 'Studio', badge: null, icon: 'generate', href: '/app/studio' }] : []),
  { id: 'library', label: 'Media', badge: null, icon: 'library', href: '/app/library' },
  { id: 'jobs', label: 'Activity', badge: null, icon: 'jobs', href: '/jobs' },
  { id: 'billing', label: 'Billing', badge: null, icon: 'billing', href: '/billing' },
  { id: 'settings', label: 'Settings', badge: null, icon: 'settings', href: '/settings' }
];

export type AppPrimary = 'create' | 'studio' | 'media' | 'tools' | 'activity' | 'account';
export type AppActivity = 'video' | 'image' | 'audio';
export type AppNavItem = { id: string; label: string; href: string; glyph: AppGlyphName; badge?: string };

export const APP_ACTIVITIES: readonly AppNavItem[] = [
  { id: 'video', label: 'Video', href: '/app', glyph: 'video' },
  { id: 'image', label: 'Image', href: '/app/image', glyph: 'image' },
  { id: 'audio', label: 'Audio', href: '/app/audio', glyph: 'audio' },
];
const PRIMARY_ITEMS: readonly (AppNavItem & { id: AppPrimary })[] = [
  { id: 'create', label: 'Create', href: '/app', glyph: 'create' },
  { id: 'media', label: 'Media', href: '/app/library', glyph: 'library' },
  { id: 'tools', label: 'Tools', href: '/app/tools', glyph: 'tools' },
  ...(FEATURES.studio.maxVideoAiEditor
    ? [{ id: 'studio' as const, label: 'Studio', href: '/app/studio', glyph: 'studio' as const }]
    : []),
  { id: 'activity', label: 'Activity', href: '/jobs', glyph: 'prompt' },
  { id: 'account', label: 'Account', href: '/settings', glyph: 'settings' },
];
const TOOL_ITEMS: readonly AppNavItem[] = [
  { id: 'character-builder', label: 'Character Studio', href: '/app/tools/character-builder', glyph: 'reference' },
  { id: 'recast', label: 'Recast', href: '/app/tools/character-builder?mode=recast', glyph: 'video' },
  { id: 'storyboard', label: 'Storyboard Studio', href: '/app/tools/storyboard', glyph: 'image' },
  { id: 'angle', label: 'Angle / Perspective', href: '/app/tools/angle', glyph: 'image' },
  { id: 'upscale', label: 'Upscale', href: '/app/tools/upscale', glyph: 'image' },
  { id: 'background-removal', label: 'Background Remover', href: '/app/tools/background-removal', glyph: 'video' },
  { id: 'restore-video', label: 'Restore Video', href: '/app/tools/restore-video', glyph: 'video' },
  { id: 'denoise', label: 'Denoise Video', href: '/app/tools/denoise', glyph: 'video' },
  { id: 'fix-blur', label: 'Fix Motion Blur', href: '/app/tools/fix-blur', glyph: 'video' },
  { id: 'smooth-motion', label: 'Smooth Motion', href: '/app/tools/smooth-motion', glyph: 'video' },
];
const CREATOR_TOOL_ITEMS: Record<CreatorToolId, AppNavItem> = {
  subtitles: { id: 'subtitles', label: 'Subtitles', href: '/app/tools/subtitles', glyph: 'tools' },
  'lip-sync': { id: 'lip-sync', label: 'Lip Sync', href: '/app/tools/lip-sync', glyph: 'video' },
  'product-photo-editor': { id: 'product-photo-editor', label: 'Product Photo Editor', href: '/app/tools/product-photo-editor', glyph: 'image' },
  'product-video-editor': { id: 'product-video-editor', label: 'Product Video Editor', href: '/app/tools/product-video-editor', glyph: 'video' },
  'motion-transfer': { id: 'motion-transfer', label: 'Motion Transfer', href: '/app/tools/motion-transfer', glyph: 'video' },
  'video-focus-fix': { id: 'video-focus-fix', label: 'Fix Focus', href: '/app/tools/video-focus-fix', glyph: 'video' },
};
export function canShowStudioNavigation(): boolean {
  return FEATURES.studio.maxVideoAiEditor;
}
export function getAppNavigation(
  toolsEnabled: boolean = FEATURES.workflows.toolsSection,
  studioVisible: boolean = canShowStudioNavigation(),
) {
  return PRIMARY_ITEMS.filter((item) => (
    (toolsEnabled || item.id !== 'tools') && (studioVisible || item.id !== 'studio')
  ));
}
export function getAppMenuItems(
  toolsEnabled: boolean = FEATURES.workflows.toolsSection,
  studioVisible: boolean = canShowStudioNavigation(),
): readonly AppNavItem[] {
  return [
    ...APP_ACTIVITIES,
    { id: 'library', label: 'Media', href: '/app/library', glyph: 'library' },
    ...(toolsEnabled ? PRIMARY_ITEMS.filter((item) => item.id === 'tools') : []),
    ...(studioVisible && FEATURES.studio.maxVideoAiEditor
      ? PRIMARY_ITEMS.filter((item) => item.id === 'studio')
      : []),
    ...(toolsEnabled ? TOOL_ITEMS : []),
    ...(toolsEnabled ? getReleasedCreatorToolIds().map(id => CREATOR_TOOL_ITEMS[id]) : []),
    { id: 'jobs', label: 'Activity', href: '/jobs', glyph: 'prompt' },
    { id: 'billing', label: 'Billing', href: '/billing', glyph: 'wallet' },
    { id: 'settings', label: 'Settings', href: '/settings', glyph: 'settings' },
    { id: 'connections', label: 'Connections', href: '/account/connections', glyph: 'connect' },
  ];
}
export function getAppNavigationSelection(
  pathname: string | null | undefined,
  toolsEnabled: boolean = FEATURES.workflows.toolsSection,
  studioVisible: boolean = canShowStudioNavigation(),
): { primary: AppPrimary | null; activity: AppActivity | null } {
  const path = pathname?.replace(/\/+$/, '') || '/';
  const matches = (href: string) => path === href || path.startsWith(`${href}/`);
  if (matches('/app/studio')) return { primary: studioVisible ? 'studio' : null, activity: null };
  if (matches('/app/library')) return { primary: 'media', activity: null };
  if (matches('/app/tools')) return { primary: toolsEnabled ? 'tools' : null, activity: null };
  if (matches('/jobs')) return { primary: 'activity', activity: null };
  if (['/settings', '/account/connections', '/billing'].some(matches)) return { primary: 'account', activity: null };
  const activity = path === '/app' ? 'video' : matches('/app/image') ? 'image' : matches('/app/audio') ? 'audio' : null;
  return { primary: activity ? 'create' : null, activity };
}

const LOCAL_LABELS: Record<string, [string, string]> = {
  subtitles: ['Sous-titres', 'Subtítulos'], 'lip-sync': ['Lip Sync', 'Lip Sync'],
  'product-photo-editor': ['Photo produit', 'Foto de producto'], 'product-video-editor': ['Vidéo produit', 'Video de producto'], 'motion-transfer': ['Motion Transfer', 'Transferencia de movimiento'],
  'video-focus-fix': ['Corriger la mise au point', 'Corregir el enfoque'],
  create: ['Créer', 'Crear'], media: ['Médias', 'Medios'], tools: ['Outils', 'Herramientas'], activity: ['Activité', 'Actividad'], account: ['Compte', 'Cuenta'],
  studio: ['Studio', 'Studio'],
  video: ['Vidéo', 'Video'], image: ['Image', 'Imagen'], audio: ['Audio', 'Audio'], library: ['Médias', 'Medios'], jobs: ['Activité', 'Actividad'], billing: ['Facturation', 'Facturación'], settings: ['Paramètres', 'Ajustes'], connections: ['Connexions', 'Conexiones'],
  'character-builder': ['Character Studio', 'Character Studio'], storyboard: ['Storyboard Studio', 'Storyboard Studio'], angle: ['Angle / Perspective', 'Ángulo / Perspectiva'], upscale: ['Améliorer la résolution', 'Mejorar resolución'], 'background-removal': ['Supprimer le fond', 'Eliminar fondo'],
  'restore-video': ['Restaurer une vidéo', 'Restaurar video'], denoise: ['Débruiter une vidéo', 'Reducir ruido'], 'fix-blur': ['Corriger le flou de mouvement', 'Corregir el desenfoque de movimiento'], 'smooth-motion': ['Fluidifier une vidéo', 'Suavizar el movimiento'],
};
export function appNavLabel(item: Pick<AppNavItem, 'id' | 'label'>, locale: string): string {
  return (locale === 'fr' ? LOCAL_LABELS[item.id]?.[0] : locale === 'es' ? LOCAL_LABELS[item.id]?.[1] : undefined) ?? item.label;
}
