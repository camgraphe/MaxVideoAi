import React from 'react';
import type {EditorialReaderContent} from './EditorialReader';
import type { EditorialBlock } from '@/lib/editorial/schema';
const shapes={image:<><rect x="4" y="5" width="40" height="30" rx="3"/><circle cx="15" cy="14" r="3"/><path d="m7 31 10-10 7 7 8-12 9 15"/></>,model:<path d="m24 3 19 10v22L24 45 5 35V13zm0 20 19-10M24 23 5 13m19 10v22"/>,video:<><rect x="3" y="6" width="42" height="34" rx="5"/><path d="m19 15 14 8-14 8z"/></>,file:<path d="M10 3h19l10 10v32H10zm19 0v12h10M16 24h17M16 32h17"/>};
export function EditorialVisual({block,sources,locale,featured=false}:{
  block:Extract<EditorialBlock,{type:'diagram'|'video'}>;sources:EditorialReaderContent['sources'];
  locale:'en'|'fr'|'es';featured?:boolean;
}){
 const watch={en:'Watch the demonstration',fr:'Voir la démonstration',es:'Ver la demostración'}[locale];
 if (block.type === 'diagram') return <section id={block.id}>{block.heading&&<h2>{block.heading}</h2>}<figure className="ed-sequence" aria-label={block.alt}><div>{block.nodes.map((n,i)=><React.Fragment key={i}>{i>0&&<div className="ed-transfer"><b aria-hidden="true">↓</b><span>{block.connections[i-1]}</span></div>}<div className="ed-sequence-node"><svg width="48" height="48" viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">{shapes[n.kind]}</svg><strong>{n.label}</strong></div></React.Fragment>)}</div><figcaption>{block.caption}</figcaption></figure></section>;
 const player = <iframe
   src={`https://www.youtube-nocookie.com/embed/${block.videoId}?start=${block.startSeconds}`}
   title={block.heading || watch}
   loading={featured ? 'eager' : 'lazy'}
   referrerPolicy="strict-origin-when-cross-origin"
   allowFullScreen
 />;
 return <section id={block.id} className={featured ? 'ed-lead-film' : undefined}>
   {!featured && block.heading && <h2>{block.heading}</h2>}
   <figure className="ed-source-video">
     {featured ? player : <details><summary>{watch}</summary>{player}</details>}
     <figcaption>
       {featured && block.heading && <h2>{block.heading} </h2>}
       {block.caption} — <a href={sources.find(s => s.id === block.sourceId)?.url} rel="noopener noreferrer">{block.credit}</a>
     </figcaption>
   </figure>
 </section>;
}
