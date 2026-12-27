import Link from 'next/link';
import { ArrowDownToLine } from 'lucide-react';
import type { Period, PluginReport } from '@/server/openai-plugin-analytics/types';
import { PUBLICATION } from '@/server/openai-plugin-analytics/types';
import { ReportSummary, ReportTools } from '@/components/admin/reports/ReportSummary';
import { ReportPanels, ReportLink } from '@/components/admin/reports/ReportPanels.client';
import { Activation, Paths, number, stamp } from './JourneyCharts';
import { Generations, PluginTools, UsageSignals } from './UsageSignals';

const periods: [Period,string][] = [['day','24 h'],['week','7 j'],['month','30 j']];

export function OpenAiPluginView({ report }: { report:PluginReport }) {
  const { consent, activity, production, window:w, excludeInternal } = report;
  const filter = excludeInternal ? '' : '&excludeAdmin=0';
  const calendar = w.date ? '&date='+w.date : '';
  const format = (iso:string) => w.utc ? iso.slice(0,16).replace('T',' ') : stamp(iso);
  const jobs = production?.surfaces.reduce((sum,row)=>sum+row.ready,0);
  const launches = production?.surfaces.reduce((sum,row)=>sum+row.submitted,0);
  const capped = (w.utc ? Date.parse(w.maxDate)+86_400_000 : Date.parse(w.until))-Date.parse(PUBLICATION)<30*86_400_000;
  return <div className="ar-report">
    <header className="ad-heading">
      <div>
        <h1>Plugin ChatGPT</h1>
        <p>{format(w.from)} – {format(w.until)} · {w.utc?"UTC":"Madrid"} ·{' '}
          <ReportLink prefetch={false} href={`?range=${w.period}${calendar}&excludeAdmin=${excludeInternal?'0':'1'}`}
            title={excludeInternal?'Inclure les comptes internes':'Exclure les comptes internes'}>
            {excludeInternal?'Hors admin':'Admin inclus'}
          </ReportLink>
        </p>
      </div>
      <div className="ar-title-actions">
        <nav className="ad-switch" aria-label="Période du plugin">
          {periods.map(([id,label])=><ReportLink key={id} prefetch={false} aria-current={id===w.period?'page':undefined} href={`?range=${id}${filter}`}>
            {id==='month' && capped?'Depuis la publication':label}
          </ReportLink>)}
        </nav>
        <nav className="ad-switch" aria-label="Périodes UTC terminées">
          <ReportLink aria-current={w.period==='utcDay'?'page':undefined} href={`?range=utcDay${filter}${calendar}`}>Jour UTC</ReportLink>
          <ReportLink aria-current={w.period==='utcWeek'?'page':undefined} href={`?range=utcWeek${filter}${calendar}`}>7 j UTC</ReportLink>
        </nav>
        <a className="ad-icon" aria-label="Télécharger le relevé JSON" title="Télécharger le relevé JSON"
          href={`/admin/mcp/openai/export?range=${w.period}${filter}${calendar}`}><ArrowDownToLine size={16}/></a>
      </div>
    </header>
    {w.utc && <form className="ar-title-actions" method="get">
      <input type="hidden" name="range" value={w.period}/>
      <input type="hidden" name="excludeAdmin" value={excludeInternal?'1':'0'}/>
      <label htmlFor="plugin-date">{w.period==='utcWeek'?'Dernier jour inclus':'Jour observé'}</label>
      <input className="ad-input" type="date" name="date" id="plugin-date" key={w.date}
        defaultValue={w.date ?? undefined} min={PUBLICATION.slice(0,10)} max={w.maxDate} required/>
      <button className="ad-button" type="submit">Afficher</button>
    </form>}
    <ReportSummary items={[
      {label:'Comptes liés',value:number(consent?.linked),note:'Autorisations en cours'},
      {label:'Nouveaux comptes',value:number(consent?.newAccounts),tone:'green',note:'Inscrits puis liés sur la période'},
      {label:'Comptes actifs',value:number(activity?.active),tone:'amber',note:'Au moins un outil utile réussi'},
      {label:'Médias prêts',value:number(jobs),tone:'purple',note:production?`Sur ${number(launches)} générations lancées`:'Données indisponibles'},
    ]}/>
    <ReportPanels label="Rapport du plugin" extra={<ReportTools/>} panels={[
      {id:'activation',label:'Activation',content:<Activation report={report}/>},
      {id:'generations',label:'Générations',content:<Generations report={report}/>},
      {id:'erreurs',label:'Essais et erreurs',content:<UsageSignals report={report}/>},
      {id:'outils',label:'Outils',content:<PluginTools report={report}/>},
      {id:'parcours',label:'Parcours et retours',content:<Paths report={report}/>},
    ]}/>
    <p className="ar-note ar-group">Fiche officielle ChatGPT. L’activation suit les nouvelles autorisations.
      L’activité et les générations incluent aussi les comptes déjà liés.</p>
    <details className="ar-info"><summary>Périmètre et méthode</summary>
      <p>Les autorisations conservées sont comptées depuis la publication de la fiche. Une connexion MCP est observée à la première
        initialisation, découverte des outils ou réception d’un appel authentifié. L’activité utile exclut les vérifications du compte, les autorisations de médias et le suivi des traitements.
        Ces étapes restent dans les totaux d’appels. Les outils de droits et de montage ajoutés au journal ne sont pas comptés rétroactivement. Les médias proviennent des générations rattachées aux devis OAuth de cette fiche.</p>
      <p>Les intégrations personnalisées sont suivies dans <Link prefetch={false} href="/admin/mcp">Activité MCP</Link>.
        {excludeInternal?' Les comptes internes configurés sont exclus.':' Les comptes internes configurés sont inclus.'}</p>
    </details>
  </div>;
}
