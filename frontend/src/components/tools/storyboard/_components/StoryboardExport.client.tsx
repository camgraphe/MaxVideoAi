/* eslint-disable @next/next/no-img-element */
'use client';

import { suggestDownloadFilename, triggerAppDownload } from '@/lib/download';
import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Check, ChevronDown, ChevronUp, Download, FileImage, Pencil, X } from 'lucide-react';
import { STORYBOARD_GENERATOR_PROMPT_MAX_CHARS } from '@/lib/storyboard-generator-handoff';
import { HAPPYWAN_RESOLUTIONS, isHappyWanEngineId, HAPPYWAN_PROMPT_MAX_CHARS, type HappyWanEngineId } from '@/lib/happywan';
import { storyboardVideoResolution, type StoryboardVideoResolution } from '@/lib/storyboard-destinations';
import type { StoryboardFilmPreview } from '../_lib/storyboard-film-preview';
import { filmTimes } from '@/lib/storyboard-film';
import { consistentStoryboardClock, shotTime } from '@/lib/storyboard-timing';
import type { useStoryboardScriptSave } from '../_hooks/useStoryboardScriptSave';
import { StoryboardDestination, type DestinationProps } from './StoryboardDestination.client';
import { boardPromptLabel, StoryboardPromptCopy, useStoryboardPromptCopy } from './StoryboardPromptCopy.client';
import { shotNumber } from './StoryboardTiming.client';
import s from './storyboard-desk.module.css';
import view from './storyboard-export.module.css';

type Props = {
  destination: DestinationProps;
  film?: StoryboardFilmPreview;
  boardNumber: number;
  guest: boolean;
  onFilm: (film: StoryboardFilmPreview, target: HappyWanEngineId, resolution: StoryboardVideoResolution, audio: boolean) => boolean;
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
};

export function StoryboardExport({ destination, title, portrait, onClose, onPrompt, onScene, onDownload,
  onSend, save, image, sample, pendingChanges, film, onFilm, boardNumber, guest }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const text = useRef<HTMLTextAreaElement>(null);
  const { copy, cut, opening } = destination;
  const { savedScript } = cut;
  const initial = isHappyWanEngineId(cut.target) ? cut.target : 'happywan';
  const [whole, setWhole] = useState(Boolean(film?.prompt && savedScript.plannedBoards === film.sheets.length && isHappyWanEngineId(cut.target)));
  const [target, setTarget] = useState<HappyWanEngineId>(initial);
  const [resolution, setResolution] = useState<StoryboardVideoResolution>(storyboardVideoResolution(initial, cut.resolution));
  const [audio, setAudio] = useState(Boolean(film?.audio));
  const sequence = whole && film?.prompt ? film : undefined;
  const ranges = sequence && filmTimes(sequence.sheets.map(sheet => sheet.durationSec));
  const prompt = sequence?.prompt ?? cut.prompt;
  const cuts = sequence?.cuts ?? savedScript.cuts;
  const firstOnly = !sequence && cut.firstOnly;
  const attached = !sequence && cut.attached;
  const timingLinked = sequence ? true : cut.timingLinked;
  const [persist, setPersist] = useState(true);
  const [last, setLast] = useStoryboardPromptCopy();
  const feedback = last?.prompt === prompt ? last : undefined;
  const scope = sequence ? copy.filmPrompt : film?.prompt ? boardPromptLabel(copy, boardNumber) : undefined;
  const [full, setFull] = useState(false);
  const [sending, setSending] = useState(false);
  const [sendFailed, setSendFailed] = useState<string>();
  const crop = firstOnly && image ? destination.crop : undefined;
  const source = firstOnly ? opening?.url : image ?? sample;
  const ready = Boolean(source || crop);
  const chooseModel = !sequence && ready && cut.target === 'universal';
  const help = chooseModel ? copy.chooseToSend : sample && guest ? copy.exportPublicHelp :
    sample || image ? copy.sendHelp : copy.exportDraftHelp;
  const changed = Boolean(save && !save.matches(savedScript));
  const conflict = save?.entry?.state === 'conflict';
  const saveError = save?.entry?.state === 'error';
  const busy = sending || save?.entry?.state === 'busy';
  const tooLong = prompt.length > (sequence ? HAPPYWAN_PROMPT_MAX_CHARS : STORYBOARD_GENERATOR_PROMPT_MAX_CHARS);
  const empty = !prompt.trim();
  const wrongDuration = !sequence && !consistentStoryboardClock(prompt, cuts.length - 1, cuts.at(-1)!);
  const lines = prompt.split('\n').filter(line => /^\[\d+(?:\.\d)?–/.test(line));
  const raw = full || !timingLinked || lines.length !== cuts.length - 1;

  useEffect(() => {
    const node = ref.current;
    if (node && !node.open) node.showModal();
  }, []);
  useEffect(() => {
    if (!raw || !feedback || feedback.success) return;
    text.current?.focus({ preventScroll: true });
    text.current?.select();
    text.current?.scrollIntoView({ block: 'center', behavior: 'instant' });
  }, [raw, feedback]);
  function chooseScope(all: boolean) {
    setWhole(all);
    setFull(false);
    setLast(undefined);
    setSendFailed(undefined);
  }
  async function send() {
    if (busy || chooseModel) return;
    if (!ready) return onScene();
    if (tooLong || empty || wrongDuration) return onPrompt();
    setSendFailed(undefined);
    setSending(true);
    if (changed && persist && save && !await save.save(savedScript)) {
      if (ref.current?.open) setSending(false);
      return;
    }
    if (!ref.current?.open) return;
    const sent = sequence ? onFilm(sequence, target, resolution, audio) : await onSend();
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
        {film?.prompt && <div className={view.scope} role="group" aria-label={copy.series} data-film-scope>
          <button type="button" disabled={busy} aria-pressed={!sequence} onClick={() => chooseScope(false)}>
            {copy.thisBoard} <span>· {savedScript.cuts.at(-1)} s</span>
          </button>
          <button type="button" disabled={busy} aria-pressed={Boolean(sequence)} onClick={() => chooseScope(true)}>
            {copy.allBoards.replace('{count}', String(film.sheets.length))} <span>· {film.cuts.at(-1)} s</span>
          </button>
        </div>}
        {film?.issue && <p className={s.help}>{({ length:copy.filmLong, orientation:copy.filmFormat,
          prompt:copy.filmDetached, size:copy.filmSize })[film.issue]}</p>}
        {sequence && ranges ? <div className={view.sheets} data-film-sheets>
          {sequence.sheets.map((sheet, i) => <figure key={sheet.imageUrl}>
            <img src={sheet.thumbUrl || sheet.imageUrl} alt={copy.boardLabel + ' ' + (i + 1)} />
            <figcaption>{copy.filmImage.replace('{n}', String(i+1))}<br/>{ranges[i].start}–{ranges[i].end} s</figcaption>
          </figure>)}
        </div> : <div className={view.preview}>
          {crop ? <div data-opening-crop className={view.crop} style={{ aspectRatio: crop.output.width / crop.output.height,
            width: `min(100%, calc(clamp(130px,26dvh,236px) * ${crop.output.width / crop.output.height}))` }}>
            <img src={image} alt={copy.openingCrop} style={{
              width: `${crop.width / crop.crop.width * 100}%`, height: `${crop.height / crop.crop.height * 100}%`,
              left: `${-crop.crop.left / crop.crop.width * 100}%`, top: `${-crop.crop.top / crop.crop.height * 100}%`,
            }}/>
          </div> : source ? <img alt={firstOnly ? copy.klingFirstFrameTitle : copy.exportReference} src={source}/> : <FileImage size={34} />}
        </div>}
        <div className={s.heading}>
          <div className={view.stats}><span>{cuts.length - 1} {copy.framesLabel}</span><span>{cuts.at(-1)} s</span>
            <span>{portrait ? '9:16' : '16:9'}</span></div>
          {!sequence && source && <button className={s.inline} type="button" onClick={() => firstOnly
            ? triggerAppDownload(source, suggestDownloadFilename(source, 'storyboard-opening'))
            : onDownload()} title={copy.cleanDownload}
            aria-label={copy.cleanDownload}><Download size={15}/>{copy.download}</button>}
        </div>
        {ready && <div className={view.attached}><Check size={15}/>{sequence ? copy.filmReady : crop
          ? `${copy.openingCrop} · ${crop.output.width}×${crop.output.height}` : firstOnly ? copy.exportOpening :
          attached ? copy.includeOpeningInExport : copy.includeReference}</div>}
        {pendingChanges && <p className={s.warning}>{copy.pendingRetouch}</p>}
        <fieldset className={s.group} disabled={busy}>
          {sequence ? <>
            <div className={s.videoSettings}>
              <label className={s.group}><strong>{copy.modelStepTitle}</strong>
                <select aria-label={copy.filmPreset} value={target} onChange={event => {
                  if (isHappyWanEngineId(event.target.value)) setTarget(event.target.value);
                }}>
                  <option value="happywan">HappyWan</option><option value="happywan-prime">HappyWan Prime</option>
                </select>
              </label>
              <label className={s.group}><strong>{copy.videoResolution}</strong>
                <select value={resolution} onChange={event => setResolution(HAPPYWAN_RESOLUTIONS.find(item => item === event.target.value) ?? '720p')}>
                  {HAPPYWAN_RESOLUTIONS.map(value => <option value={value} key={value}>{value}</option>)}
                </select>
              </label>
            </div>
            <label className={s.check}><input type="checkbox" checked={audio} onChange={event => setAudio(event.target.checked)}/>
              {copy.generateAudio}
            </label>
            {!audio && sequence.audio && <p className={s.help}>{copy.audioMuted}</p>}
          </> : <StoryboardDestination {...destination} exporting={ready}/>}
        </fieldset>
        {changed && <label className={s.check}><input type="checkbox" checked={persist} disabled={busy}
          onChange={event => setPersist(event.currentTarget.checked)}/>{copy.exportSave}</label>}
        {changed && persist && (conflict || saveError) && <p role="alert" className={s.warning}>
          {conflict ? copy.saveConflict : copy.saveError}
        </p>}
      </div>
      <div className={view.right}>
        <div className={s.heading}>
          <h3>{scope ?? copy.videoPrompt}</h3>
          {!sequence && <button type="button" className={s.inline} disabled={busy} onClick={onPrompt}><Pencil size={14}/>{copy.editPrompt}</button>}
        </div>
        {!sequence && <p className={s.help}>{timingLinked ? copy.exportPromptNote : copy.exportManualNote}</p>}
        <div className={s.heading} data-export-prompt-actions>
          {timingLinked && <button type="button" className={s.inline} onClick={() => setFull(!full)} aria-expanded={full}>
            {full ? <ChevronUp size={16}/> : <ChevronDown size={16}/>}{full ? copy.scheduleSummary : copy.fullPrompt}
          </button>}
          <StoryboardPromptCopy copy={copy} prompt={prompt} scope={scope} seconds={cuts.at(-1)}
            copied={Boolean(feedback?.success)} onResult={result => {
              setLast(result);
              if (!result.success) setFull(true);
            }}/>
        </div>
        {raw && feedback && !feedback.success && <p role="status" className={s.help}>{copy.copyManually}</p>}
        {raw ? <textarea readOnly ref={text} value={prompt} aria-label={scope ?? copy.videoPrompt} className={view.text} rows={11}/> :
          <ol className={view.shots} tabIndex={0} aria-label={scope ?? copy.videoPrompt}>
            {lines.map((line, i) => <li key={i}>
              <span><b>{shotNumber(i + 1)}</b>{shotTime(cuts, i)}</span>
              <p>{ranges && <strong>{copy.filmImage.replace('{n}', String(ranges.findIndex(range => cuts[i] < range.end) + 1))} · </strong>}{line.replace(/^\[.*?\]\s*(?:Shot \d+\.\s*)?/, '')}</p>
            </li>)}
          </ol>}
        {wrongDuration && <p className={s.warning} role="alert">{copy.promptWrongDuration}</p>}
        {tooLong && <p className={s.warning} role="alert">{copy.promptTooLong}</p>}
      </div>
    </div>
    <footer>{sendFailed === cut.target
      ? <p role="alert" className={s.warning}>{crop ? copy.openingError : copy.handoffFailed}</p>
      : <p className={s.help}>{help}</p>}
      <button className={s.primary} type="button" disabled={busy || chooseModel || (persist && conflict)} onClick={send}>
        {busy ? copy.saving : !ready ? copy.miloShotBack :
          tooLong || empty || wrongDuration ? copy.editPrompt : copy.applyToGenerator}
        <ArrowUpRight size={18}/>
      </button>
    </footer>
  </dialog>;
}
