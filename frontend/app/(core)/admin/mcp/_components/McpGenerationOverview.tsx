import type { AdminMcpOutcomes, McpOutcomeCounts } from '@/server/admin-mcp-outcomes';
import { MCP_CLIENT_LABELS } from '@/server/admin-mcp-outcomes';
import type { McpActivityMetrics } from '@/server/admin-mcp-activity';
import { ReportSummary } from '@/components/admin/reports/ReportSummary';
import { ReportTable } from '@/components/admin/reports/ReportTable.client';
import { McpRecent } from './McpRecent.client';
import { formatMcpNumber as n } from '../_lib/admin-mcp-helpers';

const labels = {...MCP_CLIENT_LABELS,other:'Non identifié'};
type Props = { outcomes:AdminMcpOutcomes; activity:McpActivityMetrics|null; pollingCalls:number|null };
export function McpSummary({outcomes:{totals:t},activity,pollingCalls}:Props) {
  return <ReportSummary items={[
    {label:'Utilisateurs actifs',value:n(activity?.activeToolUsers??null),note:'Au moins un appel d’outil'},
    {label:'Appels d’outils',value:n(activity?.toolCalls??null),tone:'green',
      note:pollingCalls===null?'Suivis de statut non mesurés':`Dont ${n(pollingCalls)} suivis de statut`},
    {label:'Vidéos prêtes',value:n(t?.videos??null),tone:'amber',note:t?`${n(t.generators)} créateurs distincts`:null},
    {label:'Images prêtes',value:n(t?.images??null),tone:'purple',note:t?`${n(t.imageGenerators)} créateurs distincts`:null},
    {label:'Audios prêts',value:n(t?.audios??null),tone:'green',note:t?`${n(t.audioGenerators)} créateurs distincts`:null},
  ]}/>;
}

const measures = ['Créateurs', 'Demandes', 'Prêts', 'Échecs ou annulations', 'En cours'];

function OutputCounts({ row, responsive = false }: { row: McpOutcomeCounts; responsive?: boolean }) {
  const media = [
    { label: 'Vidéo', values: [row.generators, row.submitted, row.videos, row.failed, row.pending] },
    { label: 'Image', values: [row.imageGenerators, row.imagesSubmitted, row.images, row.imageFailed, row.imagePending] },
    { label: 'Audio', values: [row.audioGenerators, row.audiosSubmitted, row.audios, row.audioFailed, row.audioPending] },
  ];
  function table(headings: string[], rows: typeof media, layout?: 'wide' | 'compact') {
    return <table className="mcp-breakdown" data-layout={layout} aria-label="Résultats de génération par média">
      <thead><tr>{headings.map(label => <th scope="col" key={label}>{label}</th>)}</tr></thead>
      <tbody>{rows.map(({ label, values }) => <tr key={label}>
        <td>{label}</td>
        {values.map((value, i) => <td key={headings[i + 1]}>{n(value)}</td>)}
      </tr>)}</tbody>
    </table>;
  }
  return <>
    {table(['Média', ...measures], media, responsive ? 'wide' : undefined)}
    {responsive && table(['Mesure', ...media.map(item => item.label)], measures.map((label, index) => ({
      label, values: media.map(item => item.values[index]),
    })), 'compact')}
  </>;
}

export function McpApplications({outcomes:{totals,clients}}:{outcomes:AdminMcpOutcomes}) {
  if (!totals) return <p className="ar-alert">Répartition par application indisponible.</p>;
  return <div>
    <ReportTable label="Répartition par application" headings={['Application','Comptes¹','Inscrits²','Vidéos','Images','Audios','Échecs³']}
      rows={clients.map(row => ({
        key:row.client, values:[labels[row.client],row.accounts,row.newSignups,row.videos,row.images,row.audios,
          row.failed+row.imageFailed+row.audioFailed],
        details:<OutputCounts row={row}/>,
      }))}/>
    <p className="ar-note">¹ Comptes connus à la fin de la période. Un compte peut utiliser plusieurs applications.
      L’attribution est indicative et s’appuie notamment sur l’application déclarée. Glama ne prouve pas une arrivée par son annuaire.</p>
    <p className="ar-note">² {totals.newSignups == null ? 'Inscriptions indisponibles.' :
      `${n(totals.newSignups)} nouveaux inscrits ont utilisé MCP. Leur source d’inscription reste inconnue.`} ³ Annulations comprises.</p>
  </div>;
}

export function McpGenerationOverview({outcomes:{totals,generations}}:Pick<Props,'outcomes'>) {
  return <>
    {totals && <div className="ad-grid" role="region" aria-label="Bilan des générations MCP" tabIndex={0}>
      <OutputCounts row={totals} responsive/>
    </div>}
    <h2 className="!mb-0">Générations MCP récentes</h2>
    {!generations ? <p className="ar-alert">Liste récente indisponible.</p> :
      !generations.length ? <p className="ar-empty">Aucune génération MCP enregistrée sur cette période.</p> :
      <McpRecent items={generations.map(item=>({...item,application:labels[item.client]}))}/>}
  </>;
}
