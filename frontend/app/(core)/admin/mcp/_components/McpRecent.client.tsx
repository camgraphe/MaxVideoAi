'use client';

import { useState } from 'react';
import Link from 'next/link';
import type { McpGenerationItem } from '@/server/admin-mcp-outcomes';
import { ReportTable } from '@/components/admin/reports/ReportTable.client';

type Item = McpGenerationItem & { application:string };
const date = new Intl.DateTimeFormat('fr-FR',{timeZone:'UTC',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
const media = { video:'Vidéo', image:'Image', audio:'Audio' };
const failed = new Set(['failed','cancelled','canceled','error']);
const status = (value:string|null) => value === 'completed' ? 'Prête' : failed.has(value ?? '') ?
  (value?.startsWith('cancel') ? 'Annulée' : 'Échec') : value ? 'En cours' : 'Inconnu';
export function McpRecent({items}: {items:Item[]}) {
  const [client,setClient] = useState('');
  const [type,setType] = useState('');
  const [issues,setIssues] = useState(false);
  const clients = Array.from(new Map(items.map(item=>[item.client,item.application]))).sort((a,b)=>a[1].localeCompare(b[1],'fr'));
  const selected = items.filter(row => (!client || row.client===client) && (!type || row.surface===type) &&
    (!issues || failed.has(row.status??'')));
  return <>
    <div className="ar-tools">
      <select className="ad-input" aria-label="Application MCP" value={client} onChange={event => setClient(event.target.value)}>
        <option value="">Toutes les applications</option>
        {clients.map(([key,name]) => <option value={key} key={key}>{name}</option>)}
      </select>
      <select className="ad-input" aria-label="Type de génération" value={type} onChange={event => setType(event.target.value)}>
        <option value="">Tous les médias</option>
        {Object.entries(media).map(([key,name]) => <option value={key} key={key}>{name}</option>)}
      </select>
      <button className="ad-button" aria-pressed={issues} onClick={() => setIssues(!issues)}>Échecs et annulations</button>
      <span aria-live="polite">
        {selected.length !== items.length && `${selected.length} sur `}
        {items.length === 1 ? '1 génération' : `${items.length} dernières générations`}
      </span>
    </div>
    <ReportTable label="Générations MCP récentes" headings={['Date UTC','Application','Média','État','Modèle']}
      alignLeft={[0,1,2,3,4]} limitHeight empty="Aucun résultat dans les générations récentes avec ce filtre."
      rows={selected.map(row => {
        const name = row.engineLabel || row.engineId || 'Inconnu';
        const state = status(row.status);
        const timestamp = date.format(new Date(row.createdAt));
        return {
          key:row.jobId,
          values:[row.createdAt,row.application,media[row.surface],state,name],
          display:[
            <Link key="job" prefetch={false} title={row.jobId} href={'/admin/jobs?jobId='+encodeURIComponent(row.jobId)}
              aria-label={`Ouvrir le dossier du ${timestamp} UTC · ${row.application} · ${name}`}>
              {timestamp} <span aria-hidden="true">↗</span>
            </Link>,
            undefined, undefined,
            <span key="status" title={row.status || 'Inconnu'} className="ad-dot"
              data-tone={row.status === 'completed' ? 'good' : failed.has(row.status??'') ? 'bad' : undefined}>{state}</span>,
            <span key="engine" title={row.engineId || name}>{name}</span>,
          ],
        };
      })}/>
  </>;
}
