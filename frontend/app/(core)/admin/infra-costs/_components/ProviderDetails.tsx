import type { NeonInfraCostDetails, S3InfraCostDetails, VercelAggregateRow, VercelInfraCostDetails } from '@/server/infra-costs';
import { ReportRows } from '@/components/admin/reports/ReportSummary';
import { ReportTable } from '@/components/admin/reports/ReportTable.client';
import { formatDateTime, formatGb, formatNumber, formatUsd } from '../_lib/admin-infra-costs-format';

export function NeonDetails({ details }: { details: NeonInfraCostDetails }) {
  const { totals, costBreakdown: current, projectedCostBreakdown: monthly } = details;
  const items: [keyof typeof current, string, number, string][] = [
    ['computeUsd','Calcul',totals.computeCuHours,'CU-h'],
    ['storageUsd','Stockage',totals.rootBranchGbMonth+totals.childBranchGbMonth,'Go-mois'],
    ['instantRestoreUsd','Restauration',totals.instantRestoreGbMonth,'Go-mois'],
    ['snapshotStorageUsd','Instantanés',totals.snapshotStorageGbMonth,'Go-mois'],
    ['publicTransferUsd','Trafic public',totals.publicTransferGb,'Go'],
    ['privateTransferUsd','Trafic privé',totals.privateTransferGb,'Go'],
    ['extraBranchUsd','Branches supplémentaires',totals.extraBranchesMonth,'h'],
  ];
  return <>
    <h2>Neon · {details.plan}</h2>
    <p className="ar-note mb-3">Estimation selon les tarifs configurés. Trafic public prévu de {formatGb(details.projectedTotals.publicTransferGb)} pour {formatGb(details.includedPublicTransferGb)} inclus.</p>
    <ReportTable label="Coûts estimés de Neon" headings={['Poste','Usage','Cumul estimé','Fin de mois']}
      noSort={[1]} rows={items.map(([key,label,amount,unit]) => ({
        key, values:[label,amount,current[key],monthly[key]],
        display:[label,formatNumber(amount)+' '+unit,formatUsd(current[key]),formatUsd(monthly[key])],
      }))}/>
    <h2 className="mt-6">Branches</h2>
    <p className="ar-note mb-3">{totals.currentBranchCount ?? '—'} au total · {details.includedBranchesPerProject} incluses par projet · seuil de surveillance de {details.branchGuardLimit}.</p>
    <ReportTable label="Branches par projet" headings={['Projet','Total','Secondaires','États','Plus ancienne · UTC']}
      alignLeft={[0,3,4]} rows={details.branches.map(branch => ({
        key:branch.projectId, values:[branch.projectId,branch.total,branch.nonPrimary,
          Object.entries(branch.byState).map(([state,count]) => state+' × '+count).join(', '),branch.oldestNonPrimaryCreatedAt],
        display:[undefined,undefined,undefined,undefined,branch.oldestNonPrimaryCreatedAt ? formatDateTime(branch.oldestNonPrimaryCreatedAt) : '—'],
      }))}/>
  </>;
}

function VercelTable({title, rows}: {title:string; rows: VercelAggregateRow[]}) {
  return <section className="mt-5">
    <h2>{title}</h2>
    <ReportTable label={title} headings={['Nom','Lignes','Cumul facturé','Fin de mois']}
      searchable={rows.length > 10 ? 'Rechercher par nom' : undefined}
      rows={rows.map(row => ({
        key:row.key,values:[row.label,row.chargeCount,row.currentUsd,row.projectedMonthUsd],
        display:[undefined,undefined,formatUsd(row.currentUsd),formatUsd(row.projectedMonthUsd)],
      }))}/>
  </section>;
}

export function VercelDetails({ details }: { details: VercelInfraCostDetails }) {
  return <>
    <p className="ar-note">Vercel · {details.teamSlug || details.teamId || 'Compte courant'} · {formatNumber(details.chargesCount)} lignes.
      {' '}Coût effectif communiqué séparément par Vercel, {formatUsd(details.effectiveCurrentUsd)}.
      {' '}Les deux tableaux ventilent les mêmes montants facturés.</p>
    <VercelTable title="Par service" rows={details.serviceRows}/>
    <VercelTable title="Par projet" rows={details.projectRows}/>
  </>;
}

export function S3Details({ details }: { details: S3InfraCostDetails }) {
  return <>
    <div className="ar-two">
      <ReportRows title="Périmètre AWS" rows={[
        ['Service',details.serviceName],
        ['Région de facturation',details.billingRegion],
        ['Comptes liés',details.linkedAccountIds.join(', ') || 'Tous'],
        ['Filtre par étiquette',details.tagFilter ? details.tagFilter.key+' = '+details.tagFilter.values.join(', ') : 'Aucun'],
        ['Stockage de l’application',[details.bucketName,details.bucketRegion].filter(Boolean).join(' · ') || null],
      ]} description="Le stockage indiqué est celui de l’application. Le coût porte sur tout le périmètre de facturation filtré."/>
      <ReportRows title="Relevé de facturation" rows={[
        ['Début',details.dataStartDate],['Fin exclue',details.dataEndDateExclusive],
        ['Résultats',details.resultsCount],['Facteur de projection','× '+formatNumber(details.projectionFactor)],
        ['État',details.estimated ? 'Provisoire' : 'Facturé'],
      ]}/>
    </div>
    <h2 className="mt-6">Par usage</h2>
    <ReportTable label="Coûts AWS S3 par usage" headings={['Usage','Jours','Cumul','Fin de mois']}
      searchable={details.usageRows.length > 10 ? 'Chercher un usage' : undefined}
      rows={details.usageRows.map(row => ({
        key:row.key, values:[row.label,row.days,row.currentUsd,row.projectedMonthUsd],
        display:[undefined,undefined,formatUsd(row.currentUsd),formatUsd(row.projectedMonthUsd)],
      }))}/>
  </>;
}
