import type { AppNavItem } from './app-navigation';

export type MenuView = 'workspace' | 'account' | 'explore';

// Partition the authorized list. Never reconstruct destinations from a feature
// name: a disabled tool or a restricted Studio link must stay absent.
export function groupAppMenu(items: readonly AppNavItem[]) {
  const groups: Record<'create' | 'projects' | 'tools' | 'account', AppNavItem[]> = {
    create: [], projects: [], tools: [], account: [],
  };
  for (const item of items) {
    if (item.href.startsWith('/app/tools/')) groups.tools.push(item);
    else if (['video', 'image', 'audio'].includes(item.id)) groups.create.push(item);
    else if (['billing', 'settings', 'connections'].includes(item.id)) groups.account.push(item);
    else groups.projects.push(item);
  }
  return groups;
}

export function menuViewLabels(locale: string) {
  const t = (en: string, fr: string, es: string) => locale === 'fr' ? fr : locale === 'es' ? es : en;
  return {
    workspace: t('Create', 'Créer', 'Crear'),
    account: t('Account', 'Compte', 'Cuenta'),
    explore: t('Explore', 'Découvrir', 'Explorar'),
    projects: t('Workspace', 'Espace de travail', 'Espacio de trabajo'),
    tools: t('Creative tools', 'Outils de création', 'Herramientas creativas'),
    billing: t('Wallet & billing', 'Portefeuille et facturation', 'Saldo y facturación'),
  };
}
