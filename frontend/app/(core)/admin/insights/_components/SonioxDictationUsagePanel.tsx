import { ReportSummary } from '@/components/admin/reports/ReportSummary';
import { loadSonioxDictationUsage } from '@/server/soniox-dictation-usage';

const integer = new Intl.NumberFormat('fr-FR').format;
const minutes = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 }).format;
const usd = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'USD', maximumFractionDigits: 4 }).format;
const usageNotice = {
  'not-configured':'La clé de consultation des statistiques Soniox n’est pas configurée.',
  'access-denied':'La clé Soniox doit appartenir au projet de dictée et autoriser la consultation de l’utilisation et des limites.',
  unavailable:'Statistiques Soniox temporairement indisponibles.',
};

export async function SonioxDictationUsagePanel() {
  const usage = await loadSonioxDictationUsage({
    apiKey: process.env.SONIOX_USAGE_API_KEY,
    region: process.env.SONIOX_REGION,
  });
  return <section id="soniox-usage">
    <h2>Dictée Soniox</h2>
    <p className="ar-note">Sessions terminées depuis le début du suivi, sur les sept derniers jours. Les filtres des autres rapports ne s’appliquent pas.</p>
    {usage.status==='ready'?<ReportSummary items={[
      {label:'Comptes distincts',value:integer(usage.accounts)},
      {label:'Dictées',value:integer(usage.sessions),tone:'green'},
      {label:'Minutes audio',value:usage.audioMs>0 && usage.audioMs<6000?'< 0,1':minutes(usage.audioMs/60000),tone:'purple'},
      {label:'Jetons',value:integer(usage.inputAudioTokens+usage.inputTextTokens+usage.outputTextTokens),tone:'amber',
        note:[integer(usage.inputAudioTokens)+' audio reçus',integer(usage.inputTextTokens)+' texte reçus',integer(usage.outputTextTokens)+' texte produits'].join(' · ')},
      {label:'Coût Soniox',value:usage.costUsd>0 && usage.costUsd<0.0001?'< 0,0001 USD':usd(usage.costUsd)},
    ]}/>:<p className="ar-empty" role="status">{usageNotice[usage.status]}</p>}
  </section>;
}
