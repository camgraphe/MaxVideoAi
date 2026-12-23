'use client';
import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useRef, type ReactNode } from 'react';
import { ArrowUpRight, Check, ChevronLeft, History, Loader2, Plus, Redo2, Save, Undo2, X } from 'lucide-react';
import type { StoryboardHistory } from '../_hooks/useStoryboardUndo';
import type { StoryboardCopy } from '../_lib/storyboard-workspace-copy';
import type { useStoryboardScriptSave } from '../_hooks/useStoryboardScriptSave';
import type { StoryboardScript } from '@/lib/storyboard-script';
import s from './storyboard-desk.module.css';

type Props = {
  copy: StoryboardCopy; locale: string; history: StoryboardHistory;
  guest: boolean; blocked: boolean; onSignIn: () => void; open: () => void; create: () => void;
  next?: () => void;
  onExport: () => void;
  script: StoryboardScript; save?: ReturnType<typeof useStoryboardScriptSave>;
};

export function StoryboardDeskBar({ copy, locale, history, guest, blocked, onSignIn, open, create, next, onExport, script, save }: Props) {
  const saved = save?.matches(script);
  const saving = save?.entry?.state === 'busy';
  const unavailable = blocked || saving || saved || save?.entry?.state === 'conflict';
  useEffect(() => {
    function shortcuts(event: KeyboardEvent) {
      if (event.defaultPrevented || document.querySelector('dialog[open]') || !(event.metaKey || event.ctrlKey) || event.altKey) return;
      if (event.key.toLowerCase() === 's' && save) {
        event.preventDefault();
        if (!unavailable) void save.save(script);
      }
      if ((event.target as HTMLElement)?.closest?.('input,textarea,[contenteditable=true]')) return;
      if (event.key.toLowerCase() === 'z') {
        event.preventDefault();
        if (event.shiftKey) history.redo(); else history.undo();
      }
    }
    window.addEventListener('keydown', shortcuts);
    return () => window.removeEventListener('keydown', shortcuts);
  }, [history, save, script, unavailable]);
  return <header className={s.bar}>
    <Link href="/" prefetch={false} aria-label="MaxVideoAI" className={s.brand}>
      <Image src="/assets/branding/logo-mark.svg" width={30} height={30} alt="" />
    </Link>
    <Link href={`/app/tools?lang=${locale}`} prefetch={false} className={s.back} aria-label={copy.backToTools}>
      <ChevronLeft size={17}/><span>{copy.backToTools}</span>
    </Link>
    <h1>{copy.title}</h1>
    <button className={s.undo} type="button" disabled={!history.canUndo} onClick={history.undo} title={copy.undo} aria-label={copy.undo}>
      <Undo2 size={18}/><span>{copy.undo}</span>
    </button>
    <button className={s.undo} type="button" disabled={!history.canRedo} onClick={history.redo} title={copy.redo} aria-label={copy.redo}>
      <Redo2 size={18}/><span>{copy.redo}</span>
    </button>
    {save && <button type="button" disabled={unavailable} title={copy.saveInAccount} aria-label={saved ? copy.scriptSaved : copy.saveScript}
      onClick={() => void save.save(script)}>
      {saving ? <Loader2 className="animate-spin" size={17}/> : saved ? <Check size={17}/> : <Save size={17}/>}
      <span>{saved ? copy.scriptSaved : saving ? copy.saving : copy.saveScript}</span>
    </button>}
    <i aria-hidden/>
    <button type="button" disabled={blocked} onClick={open} aria-haspopup="dialog" title={copy.boards} aria-label={copy.boards}>
      <History size={18}/><span>{copy.boards}</span>
    </button>
    <button type="button" className={s.new} disabled={blocked} onClick={next ?? create} title={next ? copy.nextBoard : copy.newBoard} aria-label={next ? copy.nextBoardShort : copy.newBoard}>
      <Plus size={18}/><span>{next ? copy.nextBoardShort : copy.newBoard}</span>
    </button>
    {guest && <button type="button" className={s.login} onClick={onSignIn}>{copy.authSecondary}</button>}
    <button className={s.exportBtn} type="button" disabled={blocked || saving} aria-haspopup="dialog"
      title={copy.toCreate} aria-label={copy.toCreate} onClick={onExport}>
      <span>{copy.toCreate}</span><b>Create</b> <ArrowUpRight size={17}/>
    </button>
  </header>;
}

export function BoardDrawer({ copy, onClose, children }: { copy: StoryboardCopy; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (!ref.current?.open) ref.current?.showModal(); }, []);
  return <dialog ref={ref} aria-label={copy.boards} className={s.drawer} onClose={onClose}
    onClick={event => { if (event.target === event.currentTarget) ref.current?.close(); }}>
    <section>
      <div className={s.heading}><h2>{copy.boards}</h2><button className={s.inline} type="button" aria-label={copy.close}
        onClick={() => ref.current?.close()}><X size={21}/></button></div>
      {children}
    </section>
  </dialog>;
}
