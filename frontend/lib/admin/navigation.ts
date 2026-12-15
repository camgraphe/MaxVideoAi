export type AdminNavItem = {
  id: string;
  label: string;
  href: string;
  icon: string;
  task: string;
  keywords: string;
  parent?: string;
  download?: boolean;
};

export type AdminNavBadgeTone = 'info' | 'warn';
export type AdminNavBadge = { label: string; tone?: AdminNavBadgeTone };
export type AdminNavBadgeMap = Record<string, AdminNavBadge[]>;
export type AdminNavGroup = { id: string; label: string; items: AdminNavItem[]; secondary?: boolean };

function tool(id: string, label: string, path: string, icon: string, task: string, keywords: string, parent?: string): AdminNavItem {
  return { id, label, href: '/admin' + path, icon, task, keywords, parent };
}

/** A child is an alternate view in a work area, not another permanent sidebar entry. */
export const ADMIN_NAV_GROUPS: AdminNavGroup[] = [
  {
    id: 'overview', label: 'Pilotage', items: [
      tool('hub-health','Vue d’ensemble','','dashboard','Voir les indicateurs','today overview dashboard accueil statistiques inscriptions revenus'),
      tool('insights','Historique','/insights','insights','Comparer les périodes','insights courbes mois statistiques','hub-health'),
      tool('engines','Modèles','/engines','engines','Comparer les modèles','engines model activity moteur performance'),
      tool('routing-economics','Fournisseurs','/routing/summary','costs','Comparer les fournisseurs','routing economics prix marge fal','engines'),
      tool('video-routing','Routage','/routing','routing','Inspecter le routage','video routing tentatives fournisseurs simulation','engines'),
      tool('mcp','Assistants et MCP','/mcp','mcp','Suivre les connexions MCP','mcp activity claude clients outils essais allocations erreurs'),
      tool('openai','Plugin ChatGPT','/mcp/openai','plugin','Contrôler le plugin ChatGPT','openai oauth autorisations réactivation','mcp'),
      tool('studio-review','Milo et Studio','/assistants','assistant','Suivre Milo et les assistants','assistant review create studio astra coûts conversations','mcp'),
      tool('studio','Revue Studio','/studio','audit','Examiner les requêtes Studio','review assistant sessions requêtes','mcp'),
      tool('mobile','App mobile','/mobile','mobile','Suivre l’application mobile','ios android iphone natif native app','mcp'),
    ],
  },
  {
    id: 'clients', label: 'Suivi client', items: [
      tool('users','Utilisateurs','/users','users','Retrouver un compte','clients users email solde wallet fiche'),
      tool('jobs','Générations','/jobs','jobs','Vérifier une génération','jobs incidents erreurs échec rendu remboursé support'),
      tool('transactions','Transactions','/transactions','transactions','Retrouver une transaction','wallet activity crédits débit recharges paiement reçu remboursement'),
      tool('checkout-report','Paiements','/checkout-report','shield','Vérifier les tentatives de paiement','checkout review stripe abandons refus paiement','transactions'),
    ],
  },
  {
    id: 'content', label: 'Publication', items: [
      tool('playlists','Pages exemples','/playlists','playlists','Organiser les pages exemples','playlists galleries galerie couverture à la une familles trier ajouter vidéo'),
      tool('marketing-media','Médiathèque','/marketing-media','examples','Choisir les vidéos du site','marketing media copie bibliothèque vidéo'),
      tool('moderation','Modération','/moderation','moderation','Examiner les créations','moderation media images audios vidéos sons écouter lecteur qualité publier'),
      tool('editorial','Site et articles','/editorial','blog','Gérer les articles','editorial blog brouillon rédiger publier'),
      tool('homepage','Accueil du site','/home','homepage','Vérifier le film d’accueil et les exemples présentés','homepage home contenu','editorial'),
      tool('video-seo','SEO vidéo','/video-seo','seo','Référencer une vidéo','video publishing watch pages sitemap google','editorial'),
      tool('seo','Search Console','/seo','insights','Accéder à Search Console','google gsc seo trafic référencement indexation','editorial'),
    ],
  },
  {
    id: 'settings', label: 'Administration', secondary: true, items: [
      tool('settings','Tous les outils','/settings','settings','Rechercher un outil','settings paramètres réglages préférences thème'),
      tool('pricing','Tarifs','/pricing','costs','Gérer les tarifs','pricing prix catalogue modèles remises'),
      tool('billing-products','Produits fixes','/billing-products','transactions','Consulter les produits fixes','billing products outils tarifs','pricing'),
      tool('infra-costs','Infrastructure','/infra-costs','costs','Suivre les coûts techniques','infrastructure costs consommation hébergement stockage'),
      tool('service-notice','Message de service','/system','bell','Afficher un message de service','service notice bannière système panne'),
      tool('audit-log','Journal','/audit','audit','Lire le journal des actions','audit log historique intervention équipe changements'),
      tool('diagnostic','Diagnostic','/turnstile-diagnostic','shield','Diagnostiquer Turnstile','cloudflare connexion vérification','audit-log'),
      tool('legal','Consentements','/legal','legal','Consulter les consentements','legal contrats conditions conformité'),
      tool('reference-reviews','Droits des médias','/legal/reference-reviews','shield','Vérifier les droits des médias','reference reviews légalité image référence','legal'),
      tool('marketing','Marketing','/marketing','marketing','Gérer les consentements marketing','marketing consent newsletter','legal'),
      { ...tool('consents','Exporter les consentements','/consents.csv','consents','Exporter les consentements en CSV','consents export csv','legal'), download: true },
    ],
  },
];

export function adminNavigation(diagnostics: boolean) {
  if (diagnostics) return ADMIN_NAV_GROUPS;
  return ADMIN_NAV_GROUPS.map(group => ({
    ...group, items: group.items.filter(item => item.id !== 'diagnostic'),
  }));
}

export const ADMIN_EXTERNAL_LINKS = [
  { label: 'Ouvrir le site', href: '/' },
  { label: 'Search Console', href: 'https://search.google.com/search-console' },
];

export const ADMIN_ARCHIVE = tool('membership','Anciennes adhésions','/membership','audit','Voir les anciennes adhésions','membership history remises archives');
export const ADMIN_TOOLS = [...ADMIN_NAV_GROUPS.flatMap(group => group.items), ADMIN_ARCHIVE];
export const ADMIN_DIRECTORY = [
  { id: 'clients', title: 'Suivi client', icon: 'users', tools: ['users', 'jobs', 'transactions', 'checkout-report'] },
  { id: 'content', title: 'Publication', icon: 'playlists', tools: ['playlists', 'marketing-media', 'moderation', 'homepage', 'editorial'] },
  { id: 'agents', title: 'Assistants et applications', icon: 'mcp', tools: ['mcp', 'openai', 'studio-review', 'studio', 'mobile'] },
  { id: 'stats', title: 'Pilotage et coûts', icon: 'insights', tools: ['hub-health','insights','engines','routing-economics','video-routing','infra-costs'] },
  { id: 'rights', title: 'Visibilité et droits', icon: 'shield', tools: ['video-seo','seo','reference-reviews','legal','marketing','consents'] },
  { id: 'operations', title: 'Administration', icon: 'settings', tools: ['pricing','billing-products','service-notice','audit-log','diagnostic','membership'] },
];

export function normalizeAdminPath(pathname?: string | null): string {
  return pathname?.split(/[?#]/, 1)[0].replace(/\/+$/, '') || '/';
}

export function isAdminNavMatch(pathname: string | null | undefined, href: string): boolean {
  const current = normalizeAdminPath(pathname);
  const target = normalizeAdminPath(href);
  return current === target || (target.startsWith('/admin/') && current.startsWith(`${target}/`));
}

export function findAdminNavMatch(
  pathname: string | null | undefined, groups: AdminNavGroup[],
): { group: AdminNavGroup; item: AdminNavItem } | null {
  let best: { group: AdminNavGroup; item: AdminNavItem } | null = null;
  for (const group of groups) {
    for (const item of group.items) {
      if (isAdminNavMatch(pathname, item.href) && (!best || item.href.length > best.item.href.length)) best = { group, item };
    }
  }
  return best;
}

export function searchText(value: string) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/['’\-/.]+/g, ' ').toLowerCase().trim();
}

export function matchesAdminTool(tool: AdminNavItem, query: string) {
  const haystack = searchText([tool.label, tool.task, tool.keywords, tool.href].join(' '));
  return searchText(query).split(/\s+/).every(word => haystack.includes(word));
}

export function canPinAdminTool(item: AdminNavItem) {
  return !item.download && item.id !== 'settings' &&
    (Boolean(item.parent) || item.id === ADMIN_ARCHIVE.id || ADMIN_NAV_GROUPS.some(group => group.secondary && group.items.some(entry => entry.id === item.id)));
}
