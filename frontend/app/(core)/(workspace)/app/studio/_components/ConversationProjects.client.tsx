'use client';

import {useEffect,useId,useRef,useState,type RefObject} from 'react';
import {useRouter} from 'next/navigation';
import {ArrowUpRight,FolderOpen,Plus,Search,SquarePen,X} from 'lucide-react';
import {studioProjectSummariesSchema,type StudioProjectSummary} from '@/lib/studio/conversation-projects';
import {studioConversationEntryCopy} from '../_lib/studio-conversation-entry';
import {useStudioProjectCreation} from '../_hooks/useStudioProjectCreation';
import {ConversationProjectRow} from './ConversationProjectRow.client';
import styles from './conversation-projects.module.css';

type Props = {
  accountKey: string;
  currentProjectId?: string;
  locale: string;
  disabled?: boolean;
  showNew?: boolean;
  hasDraft?: boolean;
  preventCreate?: boolean;
  onRename?: (projectId:string)=>void;
};
type Creation = ReturnType<typeof useStudioProjectCreation>;

export function ConversationProjects(props: Props) {
  const {accountKey,locale,showNew,disabled,hasDraft,preventCreate}=props;
  const [open,setOpen]=useState(false);
  const [confirm,setConfirm]=useState(false);
  const trigger=useRef<HTMLButtonElement>(null);
  const router=useRouter();
  const creation=useStudioProjectCreation(accountKey,projectId=>router.push('/app/studio/conversation/'+encodeURIComponent(projectId)));
  const copy=studioConversationEntryCopy(locale);
  const label=locale==='fr'?'Projets':locale==='es'?'Proyectos':'Projects';
  const createLabel=locale==='fr'?'Nouvelle conversation':locale==='es'?'Nueva conversación':'New conversation';
  const start=()=>{
    if(disabled||preventCreate||creation.busy)return;
    if(hasDraft)setConfirm(true);
    else void creation.create(copy.projectName);
  };
  return <>
    {showNew&&<button type="button" data-new-chat="" className={styles.newChat} title={createLabel} aria-label={createLabel}
      aria-busy={creation.busy} disabled={disabled||preventCreate||creation.busy} onClick={start}>
      <SquarePen aria-hidden="true" size={16} strokeWidth={1.7}/><span>{creation.busy?copy.opening:createLabel}</span>
    </button>}
    <button type="button" ref={trigger} className={styles.trigger} title={label} aria-label={label} aria-haspopup="dialog"
      aria-expanded={open} disabled={disabled||creation.busy} onClick={()=>setOpen(true)}>
      <FolderOpen aria-hidden="true" size={16} strokeWidth={1.6}/><span>{label}</span>
    </button>
    {open&&<ProjectDialog key={accountKey} {...props} trigger={trigger} onClose={()=>setOpen(false)}
      start={start} creation={creation} createLabel={createLabel}/>}
    {showNew&&!open&&creation.error&&<span role="alert" className={styles.startError}>{copy[creation.error]}</span>}
    {confirm&&<DraftWarning locale={locale} onCancel={()=>setConfirm(false)}
      onConfirm={()=>{setConfirm(false);if(!preventCreate&&!disabled)void creation.create(copy.projectName);}}/>}
  </>;
}

function DraftWarning({locale,onCancel,onConfirm}:{locale:string;onCancel:()=>void;onConfirm:()=>void}) {
  const dialog=useRef<HTMLDialogElement>(null),id=useId();
  const t=(en:string,fr:string,es:string)=>locale==='fr'?fr:locale==='es'?es:en;
  useEffect(()=>{
    const element=dialog.current;
    element?.showModal();
    return ()=>element?.close();
  },[]);
  return <dialog ref={dialog} className={`${styles.dialog} ${styles.warning}`} aria-labelledby={id}
    onCancel={event=>{event.preventDefault();onCancel();}}>
    <h2 id={id}>{t('Leave this draft?', 'Quitter ce brouillon ?', '¿Salir de este borrador?')}</h2>
    <p>{t('Your conversation stays in Projects. Your unsent message will be lost.',
      'La conversation reste dans Projets. Ton message en cours sera effacé.',
      'La conversación se guarda en Proyectos. Se perderá el mensaje sin enviar.')}</p>
    <div>
      <button type="button" autoFocus onClick={onCancel}>{t('Keep writing','Continuer à écrire','Seguir escribiendo')}</button>
      <button type="button" onClick={onConfirm}>{t('Start a new chat','Ouvrir une nouvelle conversation','Abrir otra conversación')}</button>
    </div>
  </dialog>;
}

function ProjectDialog({accountKey,currentProjectId,locale,trigger,onClose,onRename,start,creation,createLabel,preventCreate}:Props&{
  trigger:RefObject<HTMLButtonElement>;onClose:()=>void;start:()=>void;creation:Creation;createLabel:string;
}) {
  const t=(en:string,fr:string,es:string)=>locale==='fr'?fr:locale==='es'?es:en;
  const router=useRouter(),id=useId(),dialog=useRef<HTMLDialogElement>(null);
  const [projects,setProjects]=useState<StudioProjectSummary[]>([]),[query,setQuery]=useState(''),[loading,setLoading]=useState(true),[failed,setFailed]=useState(false),[retry,setRetry]=useState(0);
  const copy=studioConversationEntryCopy(locale);
  useEffect(()=>{const element=dialog.current,opener=trigger.current;element?.showModal();return()=>{element?.close();opener?.focus();};},[trigger]);
  useEffect(()=>{
    const controller=new AbortController();setLoading(true);setFailed(false);
    void fetch('/api/studio/conversation-projects',{cache:'no-store',signal:controller.signal}).then(async response=>{
      const body=await response.json(),parsed=studioProjectSummariesSchema.safeParse(body.projects);
      if(!response.ok||!body.ok||!parsed.success)throw new Error('PROJECTS_UNAVAILABLE');
      if(!controller.signal.aborted)setProjects(parsed.data);
    }).catch(()=>{if(!controller.signal.aborted)setFailed(true);}).finally(()=>{if(!controller.signal.aborted)setLoading(false);});
    return()=>controller.abort();
  },[accountKey,retry]);
  const visible=projects.filter(project=>project.persistenceMode==='connected'&&project.name.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
  return <dialog ref={dialog} className={styles.dialog} aria-labelledby={id} onCancel={event=>{event.preventDefault();onClose();}} onClick={event=>{if(event.target===event.currentTarget)onClose();}}>
    <header><div><span className={styles.eyebrow}>STUDIO</span><h2 id={id}>{t('Your projects','Vos projets','Tus proyectos')}</h2></div><button autoFocus aria-label={t('Close projects','Fermer les projets','Cerrar proyectos')} onClick={onClose}><X size={18}/></button></header>
    <button className={styles.create} disabled={preventCreate||creation.busy} onClick={start}><Plus size={17}/><span>{creation.busy?copy.opening:creation.error?copy.retry:createLabel}</span><ArrowUpRight size={15}/></button>
    {creation.error&&<p role="alert" className={styles.error}>{copy[creation.error]}</p>}
    <label className={styles.search}><Search size={15}/><input type="search" aria-label={t('Search projects','Rechercher un projet','Buscar proyectos')} placeholder={t('Find a project…','Retrouver un projet…','Buscar un proyecto…')} value={query} onChange={event=>setQuery(event.target.value)} onInput={event=>setQuery(event.currentTarget.value)}/></label>
    <nav className={styles.list} aria-label={t('Saved projects','Projets enregistrés','Proyectos guardados')} aria-busy={loading}>
      {loading?<p role="status">{t('Opening your projects…','Ouverture de vos projets…','Abriendo tus proyectos…')}</p>:failed?<div role="alert"><p>{t('Your projects could not be loaded.','Vos projets n’ont pas pu être chargés.','No se han podido cargar tus proyectos.')}</p><button onClick={()=>setRetry(value=>value+1)}>{copy.retry}</button></div>:visible.length?visible.map(project=><ConversationProjectRow key={project.id} project={project} current={project.id===currentProjectId} locale={locale} onOpen={onClose} onSaved={result=>{setProjects(rows=>rows.map(row=>row.id===result.projectId?{...row,name:result.name,updatedAt:result.updatedAt}:row));onRename?.(result.projectId);router.refresh();}}/>):<p>{query?t('No matching project.','Aucun projet correspondant.','No hay proyectos que coincidan.'):t('Your conversations will live here.','Vos conversations se retrouveront ici.','Aquí verás tus conversaciones.')}</p>}
    </nav>
    <footer><small>{t('Your work stays saved as you create.','Votre travail est enregistré au fil de la création.','Tu trabajo se guarda mientras creas.')}</small></footer>
  </dialog>;
}
