'use client';

import { CalendarRange } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';

export function CustomPeriod({href,days,active}:{href:string;days:number;active:boolean}) {
  const router=useRouter();
  const [open,setOpen]=useState(false);
  const wrap=useRef<HTMLSpanElement>(null);
  const button=useRef<HTMLButtonElement>(null);
  useEffect(()=>{
    if (!open) return;
    const dismiss=(event:PointerEvent)=>{
      if (!wrap.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown',dismiss);
    return ()=>document.removeEventListener('pointerdown',dismiss);
  },[open]);
  return <span className="ar-days" data-active={active||undefined} ref={wrap}
    onKeyDown={event=>{ if (event.key==='Escape') { setOpen(false);button.current?.focus(); } }}
    onBlur={event=>{ if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}>
    <button type="button" ref={button} aria-label="Période personnalisée" title="Choisir de 2 à 90 jours"
      aria-expanded={open} onClick={()=>setOpen(!open)}>{active ? days+' j' : <CalendarRange size={15}/>}</button>
    {open && <form onSubmit={event=>{
      event.preventDefault();
      const target=new URL(href,window.location.origin);
      target.searchParams.set('days',String(new FormData(event.currentTarget).get('days')));
      const hash=window.location.hash;
      router.push(target.pathname+target.search+(/^#[a-z0-9-]{1,48}$/i.test(hash)?hash:''),{scroll:false});
      setOpen(false);
      button.current?.focus();
    }}>
      <label>Nombre de jours
        <input ref={input=>{ if (input) input.focus(); }} type="number" min={2} max={90} required name="days"
          defaultValue={active?days:14} className="ad-input"/>
      </label>
      <button type="submit" className="ad-button" data-primary>Appliquer</button>
    </form>}
  </span>;
}
