'use client';

import { useState } from 'react';
import { Download } from 'lucide-react';
import { ReportSummary, ReportRows } from '@/components/admin/reports/ReportSummary';
import { documentLabel } from '../../_lib/labels';

const date = new Intl.DateTimeFormat('fr-FR', { timeZone:'UTC', dateStyle:'medium', timeStyle:'short' });
const day = new Intl.DateTimeFormat('fr-FR', { timeZone:'UTC', dateStyle:'medium' });
type Filters = Record<'from'|'to'|'doc'|'columns', string>;

export function ExportScope({ documents, initial, invalid, preview }: {
  documents: string[]; initial: Filters; invalid: boolean;
  preview: {total:number; accounts:number; accepted:number; earliest:string|null; latest:string|null} | null;
}) {
  const [values, setValues] = useState(initial);
  const query = new URLSearchParams(initial);
  const hasChanges = Object.keys(initial).some(key => initial[key as keyof Filters] !== values[key as keyof Filters]);
  const update = (patch: Partial<Filters>) => setValues(old => ({ ...old, ...patch }));
  const keys = initial.doc && !documents.includes(initial.doc) ? [initial.doc,...documents] : documents;
  return <>
    <form action="/admin/legal/export" method="get" className="ad-filter mb-4 text-sm">
      <select className="ad-input" name="doc" aria-label="Document" value={values.doc}
        onChange={event => update({doc:event.currentTarget.value})}>
        <option value="">Tous les documents</option>
        {keys.map(key => <option key={key} value={key}>{documentLabel(key)}</option>)}
      </select>
      <label>Du <input type="date" name="from" className="ad-input" value={values.from}
        onChange={event => update({from:event.currentTarget.value})}/></label>
      <label>au <input type="date" name="to" className="ad-input" value={values.to}
        onChange={event => update({to:event.currentTarget.value})}/></label>
      <select className="ad-input" name="columns" aria-label="Colonnes" value={values.columns}
        onChange={event => update({columns:event.currentTarget.value})}>
        <option value="standard">Sans données techniques</option>
        <option value="full">Inclure IP et navigateur</option>
      </select>
      <button type="submit" className="ad-button" data-primary>Prévisualiser</button>
      <button type="button" className="ad-button" onClick={() => update({from:'',to:''})}>Toutes les dates</button>
    </form>
    {hasChanges ? <p className="ar-note" role="status">Prévisualisez la nouvelle sélection avant de télécharger le fichier.</p>
      : invalid ? <p className="ar-alert" role="alert">Vérifiez les dates et leur ordre.</p>
      : !preview ? <p className="ar-alert" role="alert">Aperçu indisponible. Réessayez avec une période plus courte.</p>
      : <>
        <ReportSummary items={[
          {label:'Lignes',value:preview.total.toLocaleString('fr-FR')},
          {label:'Comptes distincts',value:preview.accounts.toLocaleString('fr-FR'),tone:'purple'},
          {label:'Acceptations',value:preview.accepted.toLocaleString('fr-FR'),tone:'green'},
          {label:'Non acceptés',value:(preview.total-preview.accepted).toLocaleString('fr-FR'),tone:'amber'},
        ]}/>
        <div className="ar-two mt-6">
          <ReportRows title="Sélection" rows={[
            ['Document',initial.doc ? documentLabel(initial.doc) : 'Tous'],
            ['Du · UTC',initial.from ? day.format(new Date(initial.from)) : 'Origine'],
            ['Au · UTC, inclus',initial.to ? day.format(new Date(initial.to)) : 'Dernière date connue'],
            ['Première ligne · UTC',preview.earliest && date.format(new Date(preview.earliest))],
            ['Dernière ligne · UTC',preview.latest && date.format(new Date(preview.latest))],
          ]}/>
          <section>
            <h2>Contenu du CSV</h2>
            <p className="text-sm">Identifiant du compte, document, version, décision, date de l’enregistrement, langue et source.</p>
            {initial.columns === 'full' && <p className="ar-alert mt-3">Ce fichier contient aussi les adresses IP et les informations de navigateur.</p>}
            {preview.total > 0 ? <a href={'/admin/consents.csv?'+query.toString()} className="ad-button mt-4" data-primary download>
              <Download size={15}/>Télécharger le CSV</a> : <p className="ar-note mt-3">Aucune ligne sur cette période.</p>}
            <p className="ar-note mt-2">Les données sont relues au moment du téléchargement.</p>
          </section>
        </div>
      </>}
  </>;
}
