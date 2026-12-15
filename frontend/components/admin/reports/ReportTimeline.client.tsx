'use client';

import { useState } from 'react';
import { ChartColumn, Table2 } from 'lucide-react';
import { ReportTable } from './ReportTable.client';

export type ReportPoint = { start:string; total:number; part:number };
type Props = {
  title:string; data:ReportPoint[]; labels:[string,string]; zone:'UTC'|'Europe/Madrid'; end?:string;
};
const number = new Intl.NumberFormat('fr-FR');
function axisCeiling(value:number) {
  const scale = 10 ** Math.floor(Math.log10(Math.max(1,value)));
  return Math.max(1,Math.ceil(value/scale)*scale);
}

export function ReportTimeline({title,data,labels,zone,end}:Props) {
  const [point,setPoint] = useState<{start:string;index:number}|null>(null);
  const [table,setTable] = useState(false);
  if (!data.length) return <p className="ar-empty">Historique indisponible sur cette période.</p>;
  const selected = point && point.start===data[0].start ? point.index : null;
  const setSelected = (index:number)=>setPoint({start:data[0].start,index});
  const daily = data.length <= 1 || Date.parse(data[1].start)-Date.parse(data[0].start)>12*3_600_000;
  const stamp = new Intl.DateTimeFormat('fr-FR',{timeZone:zone,day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});
  const short = new Intl.DateTimeFormat('fr-FR',daily ? {timeZone:zone,day:'numeric',month:'short'} :
    {timeZone:zone,hour:'2-digit',minute:'2-digit'});
  const range = (i:number) => {
    const until = data[i+1]?.start ?? end;
    return stamp.format(new Date(data[i].start))+(until ? ' – '+stamp.format(new Date(until)) : '');
  };
  const max = axisCeiling(Math.max(...data.map(row=>Math.max(row.total,row.part))));
  const index = Math.min(data.length-1,selected ?? data.length-1);
  const row = data[index];
  const description = `${range(index)} · ${labels[0]} ${number.format(row.total)} · ${labels[1]} ${number.format(row.part)}`;
  const ticks = Array.from({length:Math.min(data.length,5)},(_,i)=>Math.round(i*(data.length-1)/Math.max(1,Math.min(data.length,5)-1)));
  const axis = zone==='UTC'?'UTC':'Madrid';
  return <section className="ar-timeline">
    <header className="ar-line"><h2>{title}</h2>
      <div className="ar-tools">
        <span className="ar-key">{labels[0]}</span><span className="ar-key" data-second>{labels[1]}</span>
        <div className="ad-switch" aria-label="Affichage de l’historique" role="group">
          <button type="button" aria-pressed={!table} aria-label="Barres" title="Barres" onClick={()=>setTable(false)}><ChartColumn size={15}/></button>
          <button type="button" aria-pressed={table} aria-label="Tableau" title="Tableau" onClick={()=>setTable(true)}><Table2 size={15}/></button>
        </div>
      </div>
    </header>
    {table ? <ReportTable label={title} headings={['Intervalle · '+axis,...labels]} limitHeight
      rows={data.map((d,i)=>({key:d.start,values:[d.start,d.total,d.part],display:[range(i)]}))}/> : <>
      <div className="ar-graph">
        <span aria-hidden="true">{number.format(max)}<span>0</span></span>
        <div className="ar-bars" tabIndex={0} role="slider" aria-label={title} aria-valuetext={description}
          aria-valuemin={1} aria-valuemax={data.length} aria-valuenow={index+1}
          onKeyDown={event=>{
            const keys:Record<string,number>={ArrowLeft:index-1,ArrowRight:index+1,ArrowDown:index-1,ArrowUp:index+1,Home:0,End:data.length-1};
            if (Object.hasOwn(keys,event.key)) {
              event.preventDefault();
              setSelected(Math.max(0,Math.min(data.length-1,keys[event.key])));
            }
          }}
          onPointerMove={event=>{
            if(event.pointerType!=='mouse') return;
            const rect=event.currentTarget.getBoundingClientRect();
            setSelected(Math.max(0,Math.min(data.length-1,Math.floor((event.clientX-rect.left)/rect.width*data.length))));
          }}
          onPointerDown={event=>{
            const rect=event.currentTarget.getBoundingClientRect();
            setSelected(Math.max(0,Math.min(data.length-1,Math.floor((event.clientX-rect.left)/rect.width*data.length))));
          }}>
          {data.map((point,i)=><div key={point.start} data-active={index===i || undefined}>
            <span style={{height:point.total/max*100+'%'}}/>
            <i style={{height:point.part/max*100+'%'}}/>
          </div>)}
        </div>
        <div className="ar-axis" aria-hidden="true">{ticks.map(i=><span key={i}
          style={{left:'clamp(2.4em, '+(100*(i+.5)/data.length)+'%, calc(100% - 2.4em))'}}>
          {short.format(new Date(data[i].start))}
        </span>)}</div>
      </div>
      <p className="ar-note">{description} · {axis}</p>
    </>}
  </section>;
}
