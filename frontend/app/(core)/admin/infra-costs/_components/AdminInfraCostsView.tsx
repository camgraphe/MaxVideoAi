import Link from 'next/link';
import { RefreshReport } from '@/components/admin/reports/RefreshReport.client';
import type { AdminAuditLog } from '@/server/admin-audit';
import type { InfraCostsReport, InfraCostProviderId } from '@/server/infra-costs';
import { AdminPageHeader } from '@/components/admin-system/shell/AdminPageHeader';
import { ReportSummary, ReportTools } from '@/components/admin/reports/ReportSummary';
import { ReportPanels } from '@/components/admin/reports/ReportPanels.client';
import { ReportTable } from '@/components/admin/reports/ReportTable.client';
import { formatAlertLevel, formatDateTime, formatGb, formatPercent, formatUsd } from '../_lib/admin-infra-costs-format';
import { costCoverage, costDays, providerName, providerStatus, sources } from '../_lib/cost-days';
import { CostTimeline } from './CostTimeline.client';
import { NeonDetails, VercelDetails, S3Details } from './ProviderDetails';

type Props = { report: InfraCostsReport; auditLogs: AdminAuditLog[] | null };
const money = (value: unknown) => typeof value === 'number' && Number.isFinite(value) ? formatUsd(value) : null;

export function AdminInfraCostsView({ report, auditLogs }: Props) {
  const { known, current, projected } = costCoverage(report);
  const { neon, vercel, s3 } = report.providers;
  const { thresholds, notificationLevel, alerts, period } = report;
  const monthly = thresholds.monthlyWarningUsd;
  const partial = known < 3;
  const status = notificationLevel === 'ok' && partial ? 'Incomplet' : formatAlertLevel(notificationLevel);
  return <section className="ar-report">
    <AdminPageHeader title="Coûts d’infrastructure"
      description={`Mois en cours · Relevé du ${formatDateTime(report.generatedAtIso)} UTC · ${formatPercent(period.elapsedRatio)} du mois écoulé`}
      actions={<>
        <Link className="ad-button" href="/admin/checkout-report">Paiements</Link>
        <Link className="ad-button" href="/admin/system">Message de service</Link>
        <RefreshReport/>
      </>}/>
    <ReportSummary items={[
      {label: partial ? 'Sous-total connu' : 'Cumul du mois', value: money(current), note: 'Coûts disponibles en USD'},
      {label: partial ? 'Projection partielle' : 'Projection fin de mois', value: money(projected),
        note: projected != null && monthly > 0 ? formatPercent(projected / monthly) + ' du seuil de vigilance' : 'Selon les données reçues', tone:'purple'},
      {label:'Sources disponibles', value:known + ' / 3', note:'Neon · Vercel · AWS S3', tone:partial ? 'amber' : 'green'},
      {label:'Surveillance', value:status, note: 'Seuil critique ' + formatUsd(thresholds.monthlyCriticalUsd),
        tone: notificationLevel === 'critical' ? 'red' : partial || notificationLevel === 'warning' ? 'amber' : 'green'},
    ]}/>
    <ReportPanels label="Rapport de coûts" extra={<ReportTools/>} panels={[
      { id:'synthese', label:'Synthèse', content:<>
        {partial && <p className="ar-alert mb-3">Les sources manquantes sont exclues du calcul. Le total mensuel reste inconnu.</p>}
        <ProviderTable report={report}/>
        <CostTimeline days={costDays(report)}/>
      </> },
      { id:'neon', label:'Neon', content:neon.details ? <NeonDetails details={neon.details}/> : <Missing name="neon" report={report}/> },
      { id:'vercel', label:'Vercel', content:vercel.details ? <VercelDetails details={vercel.details}/> : <Missing name="vercel" report={report}/> },
      { id:'s3', label:'AWS S3', content:s3.details ? <S3Details details={s3.details}/> : <Missing name="s3" report={report}/> },
      { id:'alertes', label:'Alertes et seuils', count:alerts.length,
        content:<><Alerts report={report}/><RecentAlerts auditLogs={auditLogs}/></> },
    ]}/>
  </section>;
}

function Missing({ name, report }: { name: InfraCostProviderId; report: InfraCostsReport }) {
  const provider = report.providers[name];
  const status = provider.error?.match(/(?:status|with|HTTP)\s*(\d{3})\b/i)?.[1];
  return <section>
    <h2>{providerName[name]} · {providerStatus(report, name)}</h2>
    <p className="ar-note">{provider.configured
      ? 'Les mesures n’ont pas pu être lues. Vérifie la connexion du fournisseur puis actualise le rapport.'
      : 'Connecte la source de facturation sur le serveur pour obtenir son coût mensuel.'}
      {status && ` (HTTP ${status})`}</p>
    {provider.setup.length > 0 && <details className="ar-info mt-4">
      <summary>Configuration requise</summary>
      <ul>{provider.setup.map(item => <li key={item} className="break-words">{item}</li>)}</ul>
    </details>}
  </section>;
}

function ProviderTable({ report }: { report: InfraCostsReport }) {
  return <ReportTable label="Coûts connus par fournisseur" alignLeft={[0,1]} headings={['Fournisseur','Source','Cumul','Fin de mois','Vigilance','Critique']}
    rows={sources.map(key => {
      const row = report.providers[key];
      const current = row.details && !row.error ? row.money.currentUsd : null;
      const projected = row.details && !row.error ? row.money.projectedMonthUsd : null;
      const warning = report.thresholds[`${key}MonthlyWarningUsd`];
      const critical = report.thresholds[`${key}MonthlyCriticalUsd`];
      const state = providerStatus(report,key);
      return {
        key, values:[providerName[key],state,current,projected,warning,critical],
        display:[<a key="source" href={'#'+key}>{providerName[key]} →</a>,
          <span key="status" className="ad-dot" data-tone={current === null ? 'warn' : 'good'}>{state}</span>,
          money(current), money(projected), formatUsd(warning), formatUsd(critical)],
      };
    })}/>;
}

function Alerts({ report }: { report: InfraCostsReport }) {
  const { thresholds, notifications, alerts } = report;
  const neon = report.providers.neon.details;
  return <>
    <p className="ar-note mb-3">Vigilance globale à {formatUsd(thresholds.monthlyWarningUsd)} · Critique à {formatUsd(thresholds.monthlyCriticalUsd)}.
      {' '}E-mail {notifications.emailConfigured ? 'configuré' : 'non configuré'} · Slack {notifications.slackConfigured ? 'configuré' : 'non configuré'}.</p>
    <ReportTable label="Points à surveiller" headings={['Source','Niveau','Motif','Détail']} alignLeft={[0,1,2,3]}
      empty="Aucun seuil atteint sur les sources disponibles." rows={alerts.map((alert,index) => {
        const name = alert.provider === 'total' ? 'Ensemble' : providerName[alert.provider];
        const reason = {branch:'Branches',usage:'Transfert',cost:'Coût estimé',configuration:'Configuration'}[alert.kind];
        const detail = alert.kind === 'cost' && alert.projectedMonthUsd != null && alert.thresholdUsd != null
          ? formatUsd(alert.projectedMonthUsd)+' / '+formatUsd(alert.thresholdUsd)
          : alert.kind === 'branch' && neon ? (neon.totals.currentBranchCount ?? '—') + ' / ' + neon.branchGuardLimit
          : alert.kind === 'usage' && neon ? formatGb(neon.projectedTotals.publicTransferGb)+' / '+formatGb(neon.includedPublicTransferGb)
          : alert.provider !== 'total' ? providerStatus(report,alert.provider) : 'Coût global à vérifier';
        return {key:String(index),values:[name,formatAlertLevel(alert.level),reason,detail]};
      })}/>
  </>;
}

function RecentAlerts({ auditLogs }: Pick<Props, 'auditLogs'>) {
  return <section className="mt-6">
    <div className="ar-line mb-3">
      <h2>Dernières alertes enregistrées</h2>
      <Link href="/admin/audit?action=INFRA_COST_ALERT" className="text-sm">Ouvrir le journal →</Link>
    </div>
    {auditLogs === null ? <p className="ar-note">Historique indisponible.</p>
      : <ReportTable label="Historique des alertes" headings={['Date · UTC','Niveau','Cumul','Projection']} alignLeft={[0,1]}
        empty="Aucune alerte enregistrée." rows={auditLogs.map(log => {
          const meta = log.metadata;
          const level = meta?.alertLevel;
          const status = level === 'warning' || level === 'critical' || level === 'ok' ? formatAlertLevel(level) : '—';
          const current = typeof meta?.currentUsd === 'number' ? meta.currentUsd : null;
          const estimate = typeof meta?.projectedMonthUsd === 'number' ? meta.projectedMonthUsd : null;
          return {
            key: String(log.id), values:[log.createdAt,status,current,estimate],
            display:[formatDateTime(log.createdAt),status,money(current),money(estimate)],
          };
        })}/>}
  </section>;
}
