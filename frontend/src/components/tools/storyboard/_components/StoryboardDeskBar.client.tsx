'use client';
import { useThemePreference } from '@/hooks/useThemePreference';
import { useEffect, useRef, type ReactNode } from 'react';
import { Moon, Sun, ArrowUpRight, Check, History, Loader2, Plus, Redo2, Save, Sparkles, Undo2, X } from 'lucide-react';
import type { StoryboardHistory } from '../_hooks/useStoryboardUndo';
import type { StoryboardCopy } from '../_lib/storyboard-workspace-copy';
import type { useStoryboardScriptSave } from '../_hooks/useStoryboardScriptSave';
import type { StoryboardScript } from '@/lib/storyboard-script';
import s from './storyboard-desk.module.css';

type Props = {
  copy: StoryboardCopy; history: StoryboardHistory;
  blocked: boolean; open: () => void; create: () => void;
  next?: () => void;
  onExport?: () => void;
  mobileTarget?: { label: string; price?: string; onClick: () => void; clear: () => void };
  script: StoryboardScript; save?: ReturnType<typeof useStoryboardScriptSave>;
};

export function StoryboardDeskBar({ copy, history, blocked, open, create, next, onExport, script, save, mobileTarget }: Props) {
  const { resolvedTheme, setPreference } = useThemePreference();
  const dark = resolvedTheme === 'dark';
  const themeName = dark ? copy.lightTheme : copy.darkTheme;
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
    <h1>{copy.title}</h1>
    {mobileTarget && <div className={s.mobileTarget} data-mobile-target>
      <button type="button" onClick={mobileTarget.onClick} disabled={blocked}
        aria-label={copy.miloShotBack + ' · ' + mobileTarget.label}>
        <Sparkles size={16} aria-hidden/>
        <b>Milo · {mobileTarget.label}</b>
      </button>
      {mobileTarget.price && <small>{copy.editImage} · {mobileTarget.price}</small>}
      <button type="button" aria-label={copy.clearSelection} onClick={mobileTarget.clear} disabled={blocked}><X size={15}/></button>
    </div>}
    <button className={s.theme} type="button" aria-label={themeName} title={themeName}
      onClick={() => setPreference(dark ? 'light' : 'dark')}>
      {dark ? <Sun size={18}/> : <Moon size={18}/>}
    </button>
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
    <button type="button" className={s.new} disabled={blocked || saving} onClick={next ?? create} title={next ? copy.nextBoard : copy.newBoard} aria-label={next ? copy.nextBoardShort : copy.newBoard}>
      <Plus size={18}/><span>{next ? copy.nextBoardShort : copy.newBoard}</span>
    </button>
    <button className={s.exportBtn} type="button" disabled={!onExport || blocked || saving} aria-haspopup="dialog"
      title={onExport ? copy.toCreate : copy.emptyExport} aria-label={copy.toCreate} onClick={onExport}>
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
