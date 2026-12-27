import type { McpDiagnosticCode } from '@/server/agent-api/audit-diagnostics';
import type { PluginReport } from '@/server/openai-plugin-analytics/types';
import { ReportRows } from '@/components/admin/reports/ReportSummary';
import { ReportTable } from '@/components/admin/reports/ReportTable.client';
import { number as n, percent } from './JourneyCharts';

type Props = {report:PluginReport};
const names: Record<string, string> = {
  prepare_audio_generation:'Préparation audio',confirm_audio_generation:'Confirmation audio',
  get_creator_tool_operation:'Suivi d’une opération',create_reference_upload_link:'Lien d’envoi de références',
  get_model_details:'Fiche modèle',list_models:'Catalogue des modèles',recommend_models:'Recommandation',
  compare_generation_prices:'Comparaison des prix',calculate_project_budget:'Budget du projet',
  prepare_generation:'Préparation',confirm_generation:'Confirmation',get_generation_status:'Suivi de génération',
  list_media:'Bibliothèque',get_account_status:'État du compte',import_reference_files:'Import de références',
  review_reference_rights:'Vérification des droits',record_reference_choice:'Réponse à la demande de droits',
  get_studio_timeline:'Lecture du montage',edit_studio_timeline:'Modification du montage',
  prepare_studio_export:'Préparation de l’export',confirm_studio_export:'Confirmation de l’export',get_studio_export:'Suivi de l’export',
  prepare_character_builder:'Création de personnage',list_saved_characters:'Personnages enregistrés',
};
const diagnostics:Record<McpDiagnosticCode,string> = {
  input_shape:'Structure des paramètres', reference_type:'Références fournies', reference_timing:'Durée des références',
  reference_frame_rate:'Cadence vidéo', reference_size:'Taille des références', duration:'Durée', resolution:'Résolution',
  framing:'Format', audio_toggle:'Option sonore', audio_mood:'Ambiance ou intensité', audio_variant:'Modèle audio ou tempo',
  audio_voice:'Voix', audio_text:'Script ou paroles', price_lookup:'Calcul du tarif', model_constraints:'Contraintes des modèles',
  model_selection:'Modèle ou mode',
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

export function UsageSignals({report:{activity:a,excludeInternal,window:w}}:Props) {
  if (!a) return <p className="ar-alert">Le journal d’utilisation est indisponible.</p>;
  const {friction:f,zeroBalance:z} = a;
  const lastFailure = new Intl.DateTimeFormat('fr-FR',{timeZone:w.utc?'UTC':'Europe/Madrid', day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
  const rate = (errors:number, calls:number) => n(errors)+' / '+n(calls)+' · '+percent(errors,calls);
  return <>
    <div className="ar-two">
      <ReportRows title="Échecs par périmètre" rows={[
        ['Hors admin',rate(a.failures-a.internalFailures,a.calls-a.internalCalls)],
        ...(!excludeInternal ? [['Admin uniquement',rate(a.internalFailures,a.internalCalls)],['Ensemble',rate(a.failures,a.calls)]] as [string,string][] : []),
      ]} description="Échecs sur appels reçus par MaxVideoAI. Un refus avant lancement compte aussi."/>
      <section>
        <h2>Comparer avec OpenAI</h2>
        {w.utc && !excludeInternal ? <>
          <p className="ar-note">Période UTC terminée, essais internes inclus. Le portail peut aussi compter des appels interrompus avant leur arrivée chez MaxVideoAI.</p>
          <a className="ad-button" href={`?range=${w.period}&excludeAdmin=1&date=${w.date}#erreurs`}>
            Isoler les appels hors admin
          </a>
        </> : <>
          <p className="ar-note">Choisis la même période UTC avec les essais admin. Les appels interrompus avant leur arrivée chez MaxVideoAI peuvent manquer ici.</p>
          <a className="ad-button" href={`?range=${w.utc?w.period:'utcDay'}&excludeAdmin=0${w.date?'&date='+w.date:''}#erreurs`}>
            {w.utc?'Voir la période':'Voir hier'} en UTC · admin inclus
          </a>
        </>}
      </section>
    </div>
    <div>
      <h2>Appels bloqués ou en erreur · {n(a.failures)} sur {n(a.calls)}</h2>
      <ReportTable label="Causes signalées" headings={['Outil','Périmètre','Erreur','Précision','Modèle','Appels','Comptes',w.utc?'Dernier · UTC':'Dernier · Madrid']}
        searchable="Filtrer par outil, erreur ou modèle" alignLeft={[0,1,2,3,4]} limitHeight
        empty="Aucun échec enregistré sur la période."
        rows={a.failureDetails.map(e=>({ key:[e.tool,e.code,e.diagnostic,e.internal,e.model].join(':'),
          values:[names[e.tool]??e.tool,e.internal?'Admin':'Hors admin',e.code==='ZERO_CREDIT_BALANCE'?'Solde à zéro avant devis':e.code==='UNKNOWN'?'Sans code':e.code,
            e.diagnostic ? diagnostics[e.diagnostic] ?? 'Non précisée' : 'Non précisée',e.model ?? '—',e.calls,e.accounts,Date.parse(e.lastAt)],
          display:[<span key="name" title={e.tool}>{names[e.tool]??e.tool}</span>,undefined,undefined,undefined,undefined,undefined,undefined,
            lastFailure.format(new Date(e.lastAt))],
        }))}/>
      <p className="ar-note">Un compte peut figurer sur plusieurs lignes. Le modèle reste vide si la comparaison porte sur plusieurs modèles ou si le journal ne l’identifie pas.</p>
    </div>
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
