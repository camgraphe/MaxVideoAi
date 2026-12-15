import Link from 'next/link';
import type { MetricsRange } from '@/lib/admin/types';
import { buildAdminUsersHref } from '@/lib/admin/registration-reporting';
import type { readActivationHistory } from '@/server/admin-metrics/admin-history';
import { ReportRows, ReportSummary } from '@/components/admin/reports/ReportSummary';
import { ReportTable } from '@/components/admin/reports/ReportTable.client';

const date=new Intl.DateTimeFormat('fr-FR',{day:'numeric',month:'short',year:'numeric',timeZone:'Europe/Madrid'});
const number=new Intl.NumberFormat('fr-FR',{maximumFractionDigits:2}).format;
const day=(n?:number|null)=>n==null?null:number(n)+' j';
const pct=(n?:number|null)=>n==null?null:number(n*100)+' %';

export function ActivationPanel({data,range,excludeAdmin}:{
  data:Awaited<ReturnType<typeof readActivationHistory>>;range:MetricsRange;excludeAdmin:boolean;
}) {
  const {signup,usage,top}=data;
  const cohort=signup?.signupCohort;
  const mature=usage?.mature;
  return <>
    <ReportSummary items={[
      {label:'Inscriptions',value:cohort?.registrations,note:<Link prefetch={false} href={buildAdminUsersHref(range,excludeAdmin)}>Ouvrir les comptes →</Link>,tone:'blue'},
      {label:'Première recharge',value:cohort?.topups,note:'Dans les 30 jours',tone:'green'},
      {label:'Conversion',value:pct(signup?.signupToTopUpConversion),note:cohort?.inProgress?'Suivi en cours':'Inscription → recharge',tone:'purple'},
      {label:'Délai moyen',value:day(signup?.avgTimeSignupToFirstTopUpDays),note:'Avant la première recharge',tone:'amber'},
    ]}/>
    <p className="ar-note">Nouveaux comptes de la période. {cohort?.inProgress?'Certains ont moins de 30 jours. Le taux de conversion peut encore évoluer.':!cohort?'Cohorte indisponible.':null}</p>
    <div className="ar-two">
      <ReportRows title="Usage après recharge" rows={[
        ['Générations par compte rechargé',usage?.avgRenders==null?null:number(usage.avgRenders)],
        ['Médiane par compte rechargé',usage?.medianRenders==null?null:number(usage.medianRenders)],
        ['Actifs les deux dernières semaines',usage?.returning],
      ]} description="Moyenne et médiane sur la période, comptes à zéro inclus. Les retours comptent les utilisateurs actifs sur chacune des deux dernières tranches de 7 jours."/>
      <ReportRows title="Première génération en 30 jours" rows={[
        ['Comptes avec recharge',usage?.payers],
        ['Avec 30 jours de recul',mature],
        ['Ont généré dans ce délai',mature && usage?number(usage.matureConverted)+' · '+pct(usage.matureConverted/mature):null],
        ['Sans génération à 30 jours',usage?usage.mature-usage.matureConverted:null],
        ['Encore en observation',usage?usage.payers-usage.mature:null],
        ['Délai moyen après recharge',day(usage?.averageDays)],
      ]} description="Toutes les premières recharges avant le relevé. Le délai moyen inclut les activations tardives."/>
    </div>
    <section>
      <h2>Principaux comptes par débits cumulés</h2>
      <p className="ar-note">Dix premiers comptes avec recharge, depuis la création du service jusqu’au relevé. Montants en USD.</p>
      {top ? <ReportTable label="Principaux comptes" headings={['Compte','Recharges','Débits bruts','Générations','1ʳᵉ recharge','Dernière génération']}
        rows={top.map(row=>({key:row.id,values:[row.label,row.topups/100,row.charges/100,row.renders,
          new Date(row.first).getTime(),row.last ? new Date(row.last).getTime():null],
          display:[<Link key="account" prefetch={false} href={'/admin/users/'+encodeURIComponent(row.id)}>{row.label}</Link>,
            undefined,undefined,undefined,date.format(new Date(row.first)),row.last?date.format(new Date(row.last)):undefined]}))}/>
        : <p className="ar-empty">Classement indisponible.</p>}
    </section>
  </>;
}
