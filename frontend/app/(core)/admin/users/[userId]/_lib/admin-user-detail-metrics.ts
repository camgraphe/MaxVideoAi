import type { AdminMetricItem } from '@/components/admin-system/surfaces/AdminMetricGrid';
import type { AdminUserOverview } from './admin-user-detail-types';
import { formatCurrency,formatNumber,formatShortDate } from './admin-user-detail-format';

export function buildMemberPulseItems({profile,wallet,usage}:AdminUserOverview):AdminMetricItem[] {
  return [
    {label:'Solde disponible',value:wallet?.balanceCents!=null?formatCurrency(wallet.balanceCents/100):null,
      helper:wallet ? wallet.balanceCents==null?'Plusieurs devises':'Portefeuille · USD':'Solde indisponible'},
    {label:'Dépenses nettes',value:wallet?formatCurrency(((wallet.stats.charge??0)-(wallet.stats.refund??0))/100):null,
      helper:'Portefeuille · Hors carte'},
    {label:'Générations terminées',value:usage?formatNumber(usage.totalRenders):null,
      helper:usage?formatNumber(usage.renders30d)+' sur 30 jours':'Activité indisponible'},
    {label:'Dernier accès',value:profile?.lastSignInAt?formatShortDate(profile.lastSignInAt):null,
      helper:profile?.createdAt?'Inscrit le '+formatShortDate(profile.createdAt):'Date d’inscription inconnue'},
  ];
}
