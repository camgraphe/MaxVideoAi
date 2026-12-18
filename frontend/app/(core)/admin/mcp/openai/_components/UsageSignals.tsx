import type { PluginReport } from '@/server/openai-plugin-analytics/types';
import { ReportRows } from '@/components/admin/reports/ReportSummary';
import { ReportTable } from '@/components/admin/reports/ReportTable.client';
import { number as n, percent } from './JourneyCharts';

type Props = {report:PluginReport};
const names: Record<string, string> = {
  get_model_details:'Fiche modèle',list_models:'Catalogue des modèles',recommend_models:'Recommandation',
  compare_generation_prices:'Comparaison des prix',calculate_project_budget:'Budget du projet',
  prepare_generation:'Préparation',confirm_generation:'Confirmation',get_generation_status:'Suivi de génération',
  list_media:'Bibliothèque',get_account_status:'État du compte',import_reference_files:'Import de références',
  review_reference_rights:'Vérification des droits',record_reference_choice:'Réponse à la demande de droits',
  get_studio_timeline:'Lecture du montage',edit_studio_timeline:'Modification du montage',
  prepare_studio_export:'Préparation de l’export',confirm_studio_export:'Confirmation de l’export',get_studio_export:'Suivi de l’export',
  prepare_character_builder:'Création de personnage',list_saved_characters:'Personnages enregistrés',
};
const media:Record<string,string> = {image:'Image',video:'Vidéo',audio:'Audio',other:'Autre'};

export function Generations({report:{production:p}}:Props) {
  if (!p) return <p className="ar-alert">Les devis et générations liés à la fiche ne sont pas disponibles.</p>;
  return <>
    <div className="ar-two">
      <ReportRows title="Devis de la période" rows={[
        ['Devis créés',n(p.quotes)],['Sans lancement, expirés',n(p.expired)],['En attente de confirmation',n(p.pending)],
        ['Comptes avec devis',n(p.quotingAccounts)],['Avec au moins un lancement associé',n(p.convertedAccounts)],
      ]}/>
      <ReportRows title="Comptes créateurs" rows={[
        ['Génération lancée',n(p.launchAccounts)],['Au moins un média prêt',n(p.readyAccounts)],
        ['Médias prêts sur deux jours distincts',n(p.repeatDays)],
      ]} description="Les lancements sont datés par la génération, même si le devis précède la période."/>
    </div>
    <ReportTable label="Générations par média" headings={['Média','Lancées','Prêtes','Échecs ou annulations','En cours','Prêtes / lancées']}
      rows={p.surfaces.map(row=>({key:row.surface,values:[media[row.surface]||row.surface,row.submitted,row.ready,row.failed,row.pending,row.submitted?row.ready/row.submitted:null],
        display:[undefined,undefined,undefined,undefined,undefined,percent(row.ready,row.submitted)]}))}
      empty="Aucune génération liée à la fiche sur cette période."/>
  </>;
}

export function UsageSignals({report:{activity:a}}:Props) {
  if (!a) return <p className="ar-alert">Le journal d’utilisation est indisponible.</p>;
  const {friction:f,zeroBalance:z} = a;
  return <>
    <div className="ar-two">
      <ReportRows title="Dernier échec d’un outil" rows={[
        ['Comptes touchés',n(f.affected)],['Même outil réussi sous 30 min',n(f.recovered)],
        ['Sans réussite observée sous 30 min',n(f.unobserved)],['Encore en observation',n(f.observing)],
        ['Même erreur répétée sur la période',n(f.repeated)],
      ]} description="Le dernier échec utile est suivi par compte et par outil. La répétition retient le même outil et le même code à 30 minutes d’intervalle au plus."/>
      <ReportRows title="Comptes avec solde à zéro signalé" rows={[
        ['Comptes touchés',n(z.affected)],['Outil utile réussi sous 30 min',n(z.resumed)],
        ['Sans reprise observée sous 30 min',n(z.unobserved)],['Encore en observation',n(z.observing)],
      ]} description="Le signal vient d’un devis refusé à solde nul. Une simple lecture du solde reste hors de ce compteur. Une reprise indique un appel utile réussi. Elle ne confirme ni recharge ni livraison."/>
    </div>
    <div>
      <h2>Au premier essai</h2>
      <ReportTable label="Vérifications avant le premier essai"
        headings={['Étape','Comptes','Vérifications repérées','Réussites','Blocage ciblé','Autres échecs']}
        empty="Aucun import, lien d’envoi ou devis demandé sur la période."
        rows={a.firstSteps.map(row => ({ key:row.step, values:[
          row.step === 'references' ? 'Import ou lien d’envoi' : 'Demande de devis',
          row.accounts,row.checked,row.succeeded,row.blocked,row.other,
        ] }))}/>
      <p className="ar-note">On retient le premier essai de chaque compte par étape sur la période. Pour un import ou un lien,
        on suit la consultation des droits et les refus pour droits manquants. Pour un devis image, vidéo ou audio,
        on suit la consultation du compte et les refus pour solde nul.</p>
      <p className="ar-note">Une vérification correspond à une consultation réussie dans les 30 minutes précédentes
        et dans la période. Le tiret indique qu’aucune lecture des droits n’est visible dans la période.
        Les données peuvent être partielles. Cette lecture ne prouve pas l’accord. Un lien créé ne prouve pas le transfert du fichier.</p>
    </div>
    <div>
      <h2>Appels bloqués ou en erreur · {n(a.failures)} sur {n(a.calls)}</h2>
      <ReportTable label="Causes signalées" headings={['Outil','Erreur','Appels','Comptes']} alignLeft={[0,1]} limitHeight
        empty="Aucun échec enregistré sur la période."
        rows={a.errors.map(e=>({ key:e.tool+':'+e.code,
          values:[names[e.tool]??e.tool,e.code==='ZERO_CREDIT_BALANCE'?'Solde à zéro avant devis':e.code==='UNKNOWN'?'Sans code':e.code,e.calls,e.accounts],
          display:[<span key="name" title={e.tool}>{names[e.tool]??e.tool}</span>],
        }))}/>
    </div>
  </>;
}

export function PluginTools({report:{activity:a}}:Props) {
  if (!a) return <p className="ar-alert">Statistiques des appels indisponibles.</p>;
  const max = Math.max(1,...a.tools.map(row=>row.calls));
  return <>
    <p className="ar-note">{n(a.calls)} appels dont {n(a.technical)} appels liés au compte, aux autorisations ou au suivi.
      En tout, {n(a.calls-a.failures)} appels ont réussi.</p>
    <ReportTable label="Outils du plugin" headings={['Outil','Comptes','Appels','Erreurs','Réussite']} limitHeight
      empty="Aucun appel enregistré sur la période."
      rows={a.tools.map(t=>({
        key:t.name,values:[names[t.name]??t.name,t.accounts,t.calls,t.failures,t.calls?(t.calls-t.failures)/t.calls:null],
        display:[<span key="name" title={t.name}>{names[t.name]??t.name}</span>,undefined,
          <span key="calls" className="ar-meter"><i style={{width:t.calls/max*100+'%'}}/>{n(t.calls)}</span>,undefined,percent(t.calls-t.failures,t.calls)],
      }))}/>
  </>;
}
