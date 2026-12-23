/* eslint-disable @next/next/no-img-element */
'use client';

import { suggestDownloadFilename, triggerAppDownload } from '@/lib/download';
import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Check, ChevronDown, Copy, Download, FileImage, Pencil, X } from 'lucide-react';
import { STORYBOARD_GENERATOR_PROMPT_MAX_CHARS } from '@/lib/storyboard-generator-handoff';
import { shotTime } from '@/lib/storyboard-timing';
import type { useStoryboardScriptSave } from '../_hooks/useStoryboardScriptSave';
import { StoryboardDestination, type DestinationProps } from './StoryboardDestination.client';
import { shotNumber } from './StoryboardTiming.client';
import s from './storyboard-desk.module.css';
import view from './storyboard-export.module.css';

type Props = {
  destination: DestinationProps;
  title: string;
  portrait: boolean;
  onClose: () => void;
  onPrompt: () => void;
  onScene: () => void;
  onDownload: () => void;
  onSend: () => boolean | Promise<boolean>;
  save?: ReturnType<typeof useStoryboardScriptSave>;
  image?: string;
  sample?: string;
  pendingChanges: boolean;
  boardPrice?: string;
};

export function StoryboardExport({ destination, title, portrait, onClose, onPrompt, onScene, onDownload,
  onSend, save, image, sample, pendingChanges, boardPrice }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const text = useRef<HTMLTextAreaElement>(null);
  const { copy, cut, opening } = destination;
  const { prompt, savedScript, firstOnly, attached, timingLinked } = cut;
  const { cuts } = savedScript;
  const [persist, setPersist] = useState(true);
  const [copied, setCopied] = useState<{ value: string; ok: boolean }>();
  const [full, setFull] = useState(false);
  const [sending, setSending] = useState(false);
  const [sendFailed, setSendFailed] = useState<string>();
  const crop = firstOnly && image ? destination.crop : undefined;
  const source = firstOnly ? opening?.url : image ?? sample;
  const ready = Boolean(source || crop);
  const changed = Boolean(save && !save.matches(savedScript));
  const conflict = save?.entry?.state === 'conflict';
  const saveError = save?.entry?.state === 'error';
  const busy = sending || save?.entry?.state === 'busy';
  const tooLong = prompt.length > STORYBOARD_GENERATOR_PROMPT_MAX_CHARS;
  const empty = !prompt.trim();
  const lines = prompt.split('\n').filter(line => /^\[\d+(?:\.\d)?–/.test(line));
  const raw = full || !timingLinked || lines.length !== cuts.length - 1;

  useEffect(() => {
    const node = ref.current;
    if (node && !node.open) node.showModal();
  }, []);
  async function copyAll() {
    try {
      await navigator.clipboard.writeText(prompt);
      setCopied({ value: prompt, ok: true });
    } catch {
      setCopied({ value: prompt, ok: false });
      setFull(true);
      requestAnimationFrame(() => text.current?.select());
    }
  }
  async function send() {
    if (busy) return;
    if (!ready) return onScene();
    if (tooLong || empty) return onPrompt();
    setSendFailed(undefined);
    setSending(true);
    if (changed && persist && save && !await save.save(savedScript)) {
      if (ref.current?.open) setSending(false);
      return;
    }
    if (!ref.current?.open) return;
    const sent = await onSend();
    if (!ref.current?.open) return;
    if (sent) onClose();
    else {
      setSendFailed(cut.target);
      setSending(false);
    }
  }

  return <dialog ref={ref} aria-label={copy.reviewExport} className={view.dialog}
    onCancel={event => { if (busy) event.preventDefault(); }} onClose={onClose}>
    <header>
      <h2>{copy.reviewExport}</h2>
      <button type="button" className={view.close} onClick={onClose} disabled={busy} aria-label={copy.close}><X size={20}/></button>
    </header>
    <div className={view.body}>
      <div className={view.left}>
        <div className={s.heading}><h3>{title}</h3>{sample && <small>{copy.sample}</small>}</div>
        <div className={view.preview}>
          {crop ? <div data-opening-crop className={view.crop} style={{ aspectRatio: crop.output.width / crop.output.height,
            width: `min(100%, calc(clamp(130px,26dvh,236px) * ${crop.output.width / crop.output.height}))` }}>
            <img src={image} alt={copy.openingCrop} style={{
              width: `${crop.width / crop.crop.width * 100}%`, height: `${crop.height / crop.crop.height * 100}%`,
              left: `${-crop.crop.left / crop.crop.width * 100}%`, top: `${-crop.crop.top / crop.crop.height * 100}%`,
            }}/>
          </div> : source ? <img alt={firstOnly ? copy.klingFirstFrameTitle : copy.exportReference} src={source}/> : <FileImage size={34} />}
        </div>
        <div className={s.heading}>
          <div className={view.stats}><span>{cuts.length - 1} {copy.framesLabel}</span><span>{cuts.at(-1)} s</span>
            <span>{portrait ? '9:16' : '16:9'}</span></div>
          {source && <button className={s.inline} type="button" onClick={() => firstOnly
            ? triggerAppDownload(source, suggestDownloadFilename(source, 'storyboard-opening'))
            : onDownload()} title={copy.cleanDownload}
            aria-label={copy.cleanDownload}><Download size={15}/>{copy.download}</button>}
        </div>
        {ready && <div className={view.attached}><Check size={15}/>{crop
          ? `${copy.openingCrop} · ${crop.output.width}×${crop.output.height}` : firstOnly ? copy.exportOpening :
          attached ? copy.includeOpeningInExport : copy.includeReference}</div>}
        {pendingChanges && <p className={s.warning}>{copy.pendingRetouch}</p>}
        <fieldset className={s.group} disabled={busy}>
          <StoryboardDestination {...destination}/>
        </fieldset>
        {changed && <label className={s.check}><input type="checkbox" checked={persist} disabled={busy}
          onChange={event => setPersist(event.currentTarget.checked)}/>{copy.exportSave}</label>}
        {changed && persist && (conflict || saveError) && <p role="alert" className={s.warning}>
          {conflict ? copy.saveConflict : copy.saveError}
        </p>}
      </div>
      <div className={view.right}>
        <div className={s.heading}>
          <h3>{copy.videoPrompt}</h3>
          <button type="button" className={s.inline} disabled={busy} onClick={onPrompt}><Pencil size={14}/>{copy.editPrompt}</button>
        </div>
        <p className={s.help}>{timingLinked ? copy.exportPromptNote : copy.exportManualNote}</p>
        {raw ? <textarea readOnly ref={text} value={prompt} aria-label={copy.fullPrompt} className={view.text} rows={11}/> :
          <ol className={view.shots}>
            {lines.map((line, i) => <li key={i}>
              <span><b>{shotNumber(i + 1)}</b>{shotTime(cuts, i)}</span>
              <p>{line.replace(/^\[.*?\]\s*(?:Shot \d+\.\s*)?/, '')}</p>
            </li>)}
          </ol>}
        <div className={s.heading}>
          {timingLinked && <button type="button" className={s.inline} onClick={() => setFull(!full)} aria-expanded={full}>
            <ChevronDown size={16}/>{full ? copy.scheduleSummary : copy.fullPrompt}
          </button>}
          <button type="button" disabled={empty} onClick={copyAll} className={s.inline}>
            <Copy size={15}/>{copied?.value === prompt && copied.ok ? copy.copied : copy.copyPrompt}
          </button>
        </div>
        {copied?.value === prompt && !copied.ok && <p role="status" className={s.help}>{copy.copyManually}</p>}
        {tooLong && <p className={s.warning} role="alert">{copy.promptTooLong}</p>}
      </div>
    </div>
    <footer>{sendFailed === cut.target
      ? <p role="alert" className={s.warning}>{crop ? copy.openingError : copy.handoffFailed}</p>
      : <p className={s.help}>{sample ? copy.exportPublicHelp : image ? copy.sendHelp : copy.exportDraftHelp}</p>}
      <button className={s.primary} type="button" disabled={busy || (persist && conflict)} onClick={send}>
        {busy ? copy.saving : !ready ? copy.nextStep + (boardPrice ? ' · ' + boardPrice : '') :
          tooLong || empty ? copy.editPrompt : copy.applyToGenerator}
        <ArrowUpRight size={18}/>
      </button>
    </footer>
  </dialog>;
}
