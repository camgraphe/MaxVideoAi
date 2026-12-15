'use client';

import Link from 'next/link';
import { useState } from 'react';
import { AdminDensity } from '@/components/admin/AdminDensity.client';
import { ReportTable } from '@/components/admin/reports/ReportTable.client';
import type { EditorialDraftSummary } from '@/server/editorial/repository';
import { editorialStage, getEditorialStatusLabel } from '../_lib/editorial-status';

const stages = [['all','Tous'],['review','À relire'],['attention','À corriger'],['running','En cours'],['live','Publiés']] as const;
type Draft = Omit<EditorialDraftSummary,'digest'|'title'>;
type Language = keyof Draft['titles'];
const dates = new Intl.DateTimeFormat('fr-FR',{dateStyle:'medium',timeStyle:'short',timeZone:'Europe/Madrid'});

export function EditorialInventory({ drafts }: { drafts: Draft[] }) {
  const [locale,setLocale] = useState<Language>('fr');
  const [stage,setStage] = useState<string>('all');
  const stageOf = (item:Draft)=>editorialStage(item.publicationStatus,item.correctionCount);
  const items = stage === 'all' ? drafts : drafts.filter(draft=>stageOf(draft) === stage);
  return <div className="ar-report ed-library">
    <header className="ad-heading">
      <div><h1>Articles</h1><p>Dernières versions enregistrées · Heure de Madrid</p></div>
      <div className="ar-title-actions">
        <div className="ad-switch" role="group" aria-label="Langue des titres">
          {(['fr','en','es'] as const).map(language=><button type="button" key={language} aria-pressed={language === locale}
            onClick={()=>setLocale(language)}>{language.toUpperCase()}</button>)}
        </div>
        <AdminDensity/>
      </div>
    </header>
    <div className="ed-filters" role="group" aria-label="Étape de publication">{stages.map(([id,label])=>
      <button key={id} type="button" aria-pressed={stage===id} onClick={()=>setStage(id)}>{label}
        <small>{id==='all' ? drafts.length : drafts.filter(item=>stageOf(item)===id).length}</small>
      </button>)}</div>
    <ReportTable label="Articles et versions" limitHeight searchable="Rechercher un titre · FR, EN, ES"
      headings={['Article','Version','État de la version','Publication vérifiée','Enregistré le']} alignLeft={[0,1,2,3,4]}
      empty={drafts.length ? 'Aucun article à cette étape.' : 'Aucun brouillon enregistré.'}
      rows={items.map(draft=>{
        const href = (version:number) => `/admin/editorial/${draft.articleId}?version=${version}&locale=${locale}`;
        const stage = stageOf(draft);
        const title = draft.titles[locale] || draft.titles.en || 'Sans titre';
        const label = draft.correctionCount ? 'Correction demandée' : getEditorialStatusLabel(draft.publicationStatus,draft.approvedAt);
        const live = draft.publishedVersion;
        return {
          key:draft.articleId, searchText:Object.values(draft.titles).join(' '),
          values:[title,draft.version,label,live,draft.createdAt],
          display:[
            <Link key="article" prefetch={false} title={title} className="ed-link" href={href(draft.version)}>{title}</Link>,
            'v'+draft.version,
            <span key="status" className="ad-dot" data-tone={stage==='attention'?'warn':stage==='live'?'good':undefined}>{label}</span>,
            live ? <Link key="verified" prefetch={false} href={href(live)}>v{live} {live!==draft.version && '· antérieure'}</Link> : '—',
            dates.format(new Date(draft.createdAt)),
          ],
        };
      })}/>
  </div>;
}
