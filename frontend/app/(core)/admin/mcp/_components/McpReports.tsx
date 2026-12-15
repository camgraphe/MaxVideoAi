import Link from 'next/link';
import { ReportRows } from '@/components/admin/reports/ReportSummary';
import { ReportTable } from '@/components/admin/reports/ReportTable.client';
import type { AdminMcpMetrics } from '@/server/admin-mcp-metrics';
import { MCP_CLIENT_LABELS } from '@/server/admin-mcp-outcomes';
import { buildMcpOverviewCards, formatMcpMoney as money, formatMcpPercent as pct, formatMcpNumber as n } from '../_lib/admin-mcp-helpers';

type Props = {metrics: AdminMcpMetrics};

export function McpTools({metrics:m}:Props) {
  const a = m.activity;
  const max = Math.max(1,...(m.toolUsage??[]).map(row=>row.calls));
  return <>
    {a ? <div className="ar-two">
      <ReportRows title="Connexions authentifiées" rows={[
        ['Comptes connectés',n(a.connectedUsers)],['Première connexion',n(a.newConnectedUsers)],
        ['Déjà connectés avant cette période',n(a.returningConnectedUsers)],['Initialisations',n(a.connectionEvents)],
      ]}/>
      <ReportRows title="Réponses des outils" rows={[
        ['Appels réussis',n(a.successfulToolCalls)],['Échecs',n(a.failedToolCalls)],
        ['Taux de réussite',pct(a.toolSuccessRate)],['Suivis de statut',n(m.pollingCalls)],
      ]}/>
    </div> : <p className="ar-alert">Activité des outils indisponible.</p>}
    {m.toolUsage && <div>
      <h2>Outils les plus utilisés</h2>
      <ReportTable label="Utilisation des outils MCP" headings={['Outil','Appels','Utilisateurs','Échecs','Réussite']}
        empty="Aucun appel enregistré sur cette période." rows={m.toolUsage.map(row => ({
          key:row.tool,values:[row.tool,row.calls,row.users,row.failures,row.successRate],
          display:[undefined,<span className="ar-meter" key="calls"><i style={{width:row.calls/max*100+'%'}}/>{n(row.calls)}</span>,
            undefined,undefined,pct(row.successRate)],
        }))}/>
      <p className="ar-note">Les 20 premiers outils par nombre d’appels. Un appel de suivi ne crée aucun média.</p>
    </div>}
  </>;
}

export function McpErrors({metrics:m}:Props) {
  const unknown = m.errors?.find(row => row.code==='UNKNOWN')?.count || 0;
  const codes = m.errors?.filter(row => row.code!=='UNKNOWN');
  return <div className="ar-two">
    <section><h2>Erreurs d’outil</h2>
      {!codes ? <p className="ar-alert">Journal des erreurs indisponible.</p> : null}
      {codes?.length ? <ReportRows rows={codes.map(row => [row.code,n(row.count)])} description="Jusqu’à 20 codes d’erreur par fréquence."/> :
        !unknown && codes ? <p className="ar-empty">Aucune erreur MCP enregistrée sur cette période.</p> : null}
      {unknown>0 && <p className="ar-alert">{n(unknown)} échecs sans code structuré. Le détail par outil permet de repérer les appels concernés.</p>}
    </section>
    <section><h2>Alertes de fonctionnement</h2>
      {m.alerts.length ? m.alerts.map(alert => <p key={alert.code} className="ar-alert">
        <b>{alert.code.replaceAll('_',' ')}</b> · {alert.summary} · Valeur {n(alert.value)} · Seuil {n(alert.threshold)}
      </p>) : <p className="ar-empty">Aucune alerte active pour les seuils configurés.</p>}
      <p className="ar-note">Les seuils non configurés restent désactivés. Cette page ne déclenche aucun envoi.</p>
      <p className="ar-group"><Link prefetch={false} href="/admin/assistants?source=mcp">Examiner les préparations MCP ↗</Link></p>
    </section>
  </div>;
}

const stages = {
  oauth_connected:'Connexion OAuth',trial_prepared:'Essai préparé',trial_completed:'Essai terminé',
  wallet_funded:'Portefeuille crédité',first_paid_generation:'Première génération payante',repeat_paid_generation:'Nouvelle génération payante',
};
const flags:Record<string,string> = {
  publicMarketing:'Page publique',publicIndexing:'Indexation',transport:'Transport MCP',oauth:'Connexion OAuth',
  discovery:'Découverte',paidGeneration:'Générations payantes',trial:'Essai',referenceUploads:'Fichiers de référence',
  montagePreparation:'Préparation du montage',audioGeneration:'Génération audio',studioMontageCreation:'Montage dans Studio',
};

export function McpControls({metrics:m}:Props) {
  const cards = buildMcpOverviewCards(m);
  return <>
    <div className="ar-two">
      <ReportRows title="Publication des fonctions"
        description="Configuration de publication. Les essais ont aussi leur propre réglage d’exécution."
        rows={Object.entries(m.featureFlags).map(([id,on])=>[flags[id]||id,
          <span key={id} title={id} className="ad-dot" data-tone={on?'good':undefined}>{on?'Activé':'Désactivé'}</span>])}/>
      <div>
        <ReportRows title="Connexions et ventes" rows={cards.map(c => [c.label,c.value])}/>
        <p className="ar-note">Un tiret indique que le rapport ne fournit aucun chiffre fiable pour cette mesure. Les installations ne sont pas observables directement.</p>
        <div className="ar-group ar-tools">
          <Link className="ad-button" prefetch={false} href="/admin/mcp?controls=trial">Contrôler un essai</Link>
          <Link prefetch={false} href="/admin/assistants?source=mcp">Revoir une préparation ↗</Link>
        </div>
      </div>
    </div>
    {m.funnel && <div className="ar-two">
      <ReportRows title="Parcours des comptes" rows={Object.entries(m.funnel).map(([key,v])=>[stages[key as keyof typeof stages]??key,n(v)])}/>
      <ReportRows title="Conversion par cohorte" rows={[
        ['Essai vers recharge',pct(m.trialToWalletRate)],['Recommandation vers devis',pct(m.recommendationToQuoteRate)],
        ['Devis vers confirmation',pct(m.quoteToConfirmRate)],['Remboursements',pct(m.refundRate)],
        ['Essais libérés',pct(m.releaseRate)],['Révocations OAuth',pct(m.revocationRate)],
      ]}/>
    </div>}
    <div className="ar-two">
      {m.clientSplit && <ReportRows title="Origine des connexions" rows={m.clientSplit.map(row=>[
        row.client==='other'?'Non identifié':MCP_CLIENT_LABELS[row.client], n(row.connections)])}
        description="Attribution par les pages d’entrée activées. Les accès directs et non identifiés sont classés ensemble. La répartition par application utilise une source distincte."/>}
      {[m.revenueCents,m.providerCostCents,m.trialCostCents,m.refundsCents].some(v=>v!=null) &&
        <ReportRows title="Coûts et montants facturés" rows={[
          ['Débits bruts',money(m.revenueCents)],['Coûts fournisseurs',money(m.providerCostCents)],
          ['Coût des essais',money(m.trialCostCents)],['Remboursements',money(m.refundsCents)],
        ]}/>}
    </div>
    {m.providerOperations && <ReportTable label="Activité des fournisseurs" headings={['Fournisseur','Essais','Acceptés','Prêts','Échecs','Replis','Retards','Coût']}
      rows={m.providerOperations.map(r=>({key:r.provider,values:[r.provider,r.attempts,r.accepted,r.completed,r.failed,r.fallbacks,r.stalledPolling,r.providerCostCents],
        display:[undefined,undefined,undefined,undefined,undefined,undefined,undefined,money(r.providerCostCents)],
        details:<>Délai moyen d’acceptation {n(r.averageAcceptanceLatencyMs)} ms · Délai final {n(r.averageTerminalLatencyMs)} ms</>}))}/>}
  </>;
}
