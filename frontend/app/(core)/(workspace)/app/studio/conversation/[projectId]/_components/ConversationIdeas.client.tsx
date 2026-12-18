'use client';

import {useEffect, useLayoutEffect, useId, useRef, useState} from 'react';
import {ArrowLeft, ArrowRight, ArrowUpRight, Film, Clapperboard, Globe2, Image as Picture, Music2, PanelsTopLeft,
  Pause, PenLine, Play, SlidersHorizontal, Video, Wallet, X} from 'lucide-react';
import {conversationIdeas, ideaCopy, type IdeaLocale} from '../_lib/conversation-ideas';
import css from '../conversation-ideas.module.css';

type Props = {locale:IdeaLocale; web:boolean; media:boolean; onDraft:(value:string)=>void};
type Idea = ReturnType<typeof conversationIdeas>[number];
const pageSize = 3;

// The same prompt keeps its photo in every language, in both the carousel and the dialog.
// Each position selects one cell in the 3 × 4 contact sheet in conversation-ideas.module.css.
const artwork: Record<Idea['id'], string> = {
  animate: '0% 0%', ugc: '50% 0%', photos: '100% 0%',
  modify: '0% 33.3333%', site: '50% 33.3333%', sound: '100% 33.3333%',
  prompt: '0% 66.6667%', references: '50% 66.6667%', estimate: '100% 66.6667%',
  image: '0% 100%', board: '50% 100%', idea: '100% 100%',
  retouch: '0% 33.3333%', concept: '50% 33.3333%',
};

export function ConversationIdeas({locale, web, media, onDraft}: Props) {
  const t = ideaCopy(locale);
  const ideas = conversationIdeas(locale, web, media);
  const pages = Math.ceil(ideas.length / pageSize);
  const [page, setPage] = useState(0);
  const [paused, setPaused] = useState(false);
  const [hovering, setHovering] = useState(false);
  const [focused, setFocused] = useState(false);
  const all = useRef<HTMLDialogElement>(null);
  const title = t('Prompt ideas', 'Idées de prompts', 'Ideas de prompts');
  const stop = t('Pause suggestions', 'Suspendre les suggestions', 'Pausar sugerencias');
  const start = t('Resume suggestions', 'Reprendre les suggestions', 'Reanudar sugerencias');
  const current = page % pages;
  const first = current * pageSize;

  useEffect(() => {
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setPaused(motion.matches);
    update();
    motion.addEventListener('change', update);
    return () => motion.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    if (paused || hovering || focused || pages < 2) return;
    const timer = window.setInterval(() => {
      if (!document.hidden && !all.current?.open) setPage(value => (value + 1) % pages);
    }, 9000);
    return () => window.clearInterval(timer);
  }, [paused, hovering, focused, pages, current]);

  function card({id, message}: Idea) {
    const incomplete = message.endsWith(' ') && !message.endsWith('. ');
    return (
      <button type="button" className={css.idea} data-idea={id} key={id} onClick={() => {
        if (all.current?.open) all.current.close();
        onDraft(message);
      }}>
        <span className={css.art} aria-hidden="true" style={{backgroundPosition: artwork[id]}}/>
        <span className={css.prompt}>{message.trim()}{incomplete ? '…' : ''}</span>
        <ArrowUpRight size={16} strokeWidth={1.6} aria-hidden="true"/>
      </button>
    );
  }

  return (
    <section className={css.ideas} data-trial-ideas="" aria-label={title}>
      <div className={css.actions}>
        <h3>{title}</h3>
        <button type="button" className={css.browse} aria-haspopup="dialog" onClick={event => {
          // WebKit does not focus a button tapped with the pointer. Give Escape a return target.
          event.currentTarget.focus({preventScroll:true});
          all.current?.showModal();
        }}>
          {t('See all', 'Tout voir', 'Ver todo')}
        </button>
        <button type="button" aria-label={paused ? start : stop} title={paused ? start : stop} onClick={() => setPaused(!paused)}>
          {paused ? <Play size={13}/> : <Pause size={13}/>}
        </button>
        <button type="button" aria-label={t('Previous ideas', 'Idées précédentes', 'Ideas anteriores')} onClick={() => setPage((current + pages - 1) % pages)}>
          <ArrowLeft size={16}/>
        </button>
        <button type="button" aria-label={t('Next ideas', 'Idées suivantes', 'Ideas siguientes')} onClick={() => setPage((current + 1) % pages)}>
          <ArrowRight size={16}/>
        </button>
      </div>
      <div className={css.grid} aria-live={paused ? 'polite' : 'off'}
        onPointerEnter={event => { if (event.pointerType !== 'touch') setHovering(true); }}
        onPointerLeave={() => setHovering(false)}
        onFocus={() => setFocused(true)}
        onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false); }}>
        {ideas.slice(first, first + pageSize).map(card)}
      </div>
      <dialog ref={all} className={css.all} aria-label={title} onClick={event => {
        if (event.target === event.currentTarget) all.current?.close();
      }}>
        <div className={css.actions}>
          <h3>{title}</h3>
          <button type="button" aria-label={t('Close', 'Fermer', 'Cerrar')} onClick={() => all.current?.close()}><X size={18}/></button>
        </div>
        <div className={css.grid}>{ideas.map(card)}</div>
      </dialog>
    </section>
  );
}

export function ConversationShortcuts({locale,web,media,onDraft,blocked,onEdit,editing}:Props & {blocked:boolean;onEdit?:()=>void;editing?:boolean}) {
  const t = ideaCopy(locale);
  const [open,setOpen]=useState(false);
  const trigger=useRef<HTMLButtonElement>(null);
  const root=useRef<HTMLDivElement>(null);
  const menu=useRef<HTMLDivElement>(null);
  const title=t('Tools','Outils','Herramientas');
  // The empty chat is centered, while a thread puts Tools at the bottom.
  // Keep the first action inside the conversation, including above a mobile keyboard.
  useLayoutEffect(()=>{
    const anchor=root.current,box=menu.current;
    const chat=anchor?.closest<HTMLElement>('#milo-conversation [data-empty]');
    if(!open||!anchor||!box||!chat)return;
    const viewport=window.visualViewport;
    function position(){
      if(!anchor||!box||!chat)return;
      const button=anchor.getBoundingClientRect();
      const bounds=chat.getBoundingClientRect();
      const top=viewport?.offsetTop??0;
      const bottom=top+(viewport?.height??window.innerHeight);
      const above=button.top-Math.max(top,bounds.top)-16;
      const below=Math.min(bounds.bottom,bottom)-button.bottom-16;
      box.toggleAttribute('data-below',below>above);
      box.style.setProperty('--room',Math.floor(Math.max(52,above,below))+'px');
    }
    position();
    const observer=new ResizeObserver(position);
    observer.observe(chat);observer.observe(anchor);
    chat.addEventListener('scroll',position,{passive:true});
    viewport?.addEventListener('resize',position);
    viewport?.addEventListener('scroll',position);
    return ()=>{
      observer.disconnect();
      chat.removeEventListener('scroll',position);
      viewport?.removeEventListener('resize',position);
      viewport?.removeEventListener('scroll',position);
    };
  },[open]);
  const ideas=conversationIdeas(locale,web,media);
  const quick=[
    {label:t('Create an image','Créer une image','Crear una imagen'),icon:Picture,id:'image'},
    ...(media ? [
      {label:t('Create a video','Créer une vidéo','Crear un vídeo'),icon:Film,id:'video'},
      {label:t('Modify a video','Modifier une vidéo','Modificar un vídeo'),icon:Video,id:'modify'},
      {label:t('Create audio','Créer un son','Crear audio'),icon:Music2,id:'sound'},
    ] : []),
    {label:t('Write a prompt','Écrire un prompt','Escribir un prompt'),icon:PenLine,id:'prompt'},
    {label:t('Write a storyboard','Écrire un storyboard','Escribir un storyboard'),icon:PanelsTopLeft,id:'board'},
    ...(media?[{label:t('Estimate the cost','Estimer le coût','Estimar el coste'),icon:Wallet,id:'estimate'}]:[]),
  ];
  useEffect(()=>{
    if(!open)return;
    const close=(event:PointerEvent)=>{if(!root.current?.contains(event.target as Node))setOpen(false);};
    document.addEventListener('pointerdown',close);
    return ()=>document.removeEventListener('pointerdown',close);
  },[open]);
  function choose(id:string) {
    setOpen(false);
    const value=id==='video'?t('Create a video of ', 'Crée une vidéo de ', 'Crea un vídeo de '):
      id==='sound'?t('Create audio for ', 'Crée un son pour ', 'Crea audio para '):
      id==='estimate'?t('What would it cost to ', 'Combien ça coûterait de ', '¿Cuánto costaría '):
      ideas.find(idea=>idea.id===id)?.message;
    if(value)onDraft(value);
  }
  const hintId=useId();
  const hint=t('Web searches may use extra Milo credits.', 'La recherche Web peut utiliser plus de crédits Milo.', 'La búsqueda web puede usar más créditos de Milo.');
  return <div ref={root} className={css.shortcuts}
    onBlur={event=>{if(!event.currentTarget.contains(event.relatedTarget))setOpen(false);}}
    onKeyDown={event=>{if(event.key==='Escape'&&open){event.preventDefault();event.stopPropagation();setOpen(false);trigger.current?.focus();}}}>
    <button ref={trigger} type="button" data-milo-tools="" disabled={blocked} aria-expanded={open} onClick={()=>setOpen(!open)}><SlidersHorizontal size={16}/>{title}</button>
    {open && <div ref={menu} role="group" aria-label={title} className={css.menu}>
      {onEdit&&<button type="button" disabled={blocked}
        onClick={()=>{setOpen(false);trigger.current?.focus();onEdit();}}>
        <Clapperboard size={16}/>{editing?t('Hide edit','Réduire le montage','Ocultar montaje'):t('Show edit','Montage du projet','Montaje del proyecto')}
      </button>}
      {quick.map(({icon:Icon,label,id})=><button type="button" key={id} disabled={blocked} onClick={()=>choose(id)}><Icon size={16}/>{label}</button>)}
    </div>}
    {web && <button type="button" aria-label={t('Web search','Recherche Web','Buscar en la web')} aria-describedby={hintId} className={css.web} disabled={blocked}
      onClick={()=>{setOpen(false);onDraft(t('Search the web for ', 'Cherche sur le web ', 'Busca en internet '));}}>
      <Globe2 size={16}/>{t('Web search','Recherche Web','Buscar en la web')}<span id={hintId} role="tooltip">{hint}</span>
    </button>}
  </div>;
}
