import { ADMIN_TOOLS, matchesAdminTool, searchText } from './navigation';

type Command = { label: string; href: string; icon: string; group: string };
const savedSearches = [
  { label: 'Échecs à traiter', href: '/admin/jobs?outcome=failed_action_required', keywords: 'failed errors action required failed_action_required incident' },
  { label: 'Échecs remboursés', href: '/admin/jobs?outcome=refunded_failure_resolved', keywords: 'refunded refunded_failure_resolved remboursement' },
  { label: 'Générations en attente', href: '/admin/jobs?status=pending', keywords: 'jobs pending en cours attente' },
  { label: 'Examiner les images', href: '/admin/moderation?surface=image', keywords: 'modération photos visuels' },
  { label: 'Écouter les audios', href: '/admin/moderation?surface=audio', keywords: 'modération son musique lecture' },
  { label: 'Ajouter une vidéo à la galerie', href: '/admin/playlists?add=1', keywords: 'placer un nouvel exemple page exemples insérer', related: 'playlists' },
  { label: 'Audios de démarrage', href: '/admin/playlists?starter=audio', keywords: 'exemples application starter son musique pistes', related: 'playlists' },
  { label: 'Images de démarrage', href: '/admin/playlists?starter=image', keywords: 'exemples application starter photos visuels', related: 'playlists' },
];

export function adminCommands(input: string, available = ADMIN_TOOLS): Command[] {
  const raw = input.trim();
  const [, prefix = '', term = raw] = raw.match(/^(user|users|u|compte|job|jobs|j|transaction|reçu|t|status|outcome|state):\s*(.*)$/i) ?? [];
  const q = searchText(term);
  const value = encodeURIComponent(term);
  const matches: Command[] = [];
  if (term && (!prefix || /^(user|users|u|compte)$/i.test(prefix))) {
    matches.push({ label: `Compte · ${term}`, href: `/admin/users?search=${value}`, icon: 'users', group: 'Utilisateurs' });
  }
  if (term && (!prefix || /^(job|jobs|j)$/i.test(prefix))) {
    matches.push({ label: `Génération · ${term}`, href: `/admin/jobs?jobId=${value}`, icon: 'jobs', group: 'Générations' });
  }
  if (term && (!prefix || /^(transaction|reçu|t)$/i.test(prefix))) {
    matches.push({ label: `Reçu · ${term}`, href: `/admin/transactions?q=${value}`, icon: 'transactions', group: 'Transactions' });
  }
  if (prefix && matches.length) return matches;
  const tools = available.filter(item => !item.download && matchesAdminTool(item, q))
    .map(item => ({ label: item.label, group: item.task, icon: item.icon, href: item.href }));
  const actions = savedSearches.filter(action => (!action.related || q) && q.split(/\s+/).every(word => searchText(`${action.label} ${action.keywords}`).includes(word)))
    .map(action => ({ ...action, group: 'Accès direct', icon: action.related ?? (action.href.includes('jobs') ? 'jobs' : 'moderation') }));
  return [...actions, ...tools, ...matches];
}
