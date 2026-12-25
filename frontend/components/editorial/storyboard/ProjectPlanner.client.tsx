'use client';

import React, { useRef, useState } from 'react';
import { downloadText, type Boards, type Language, type Ratio, type Values } from './prompt-model';
import { planShots, projectText, type Project } from './planner-model';
import labels from './planner-copy.json';

type Props = {
  locale: Language; href: string; values?: Values; initialCount?: Boards; initialRatio?: Ratio;
  onEdit?: (text: string, count: 1 | 2, ratio: Ratio) => void;
  edited?: { source: string; text: string };
};

export function ProjectPlanner(props: Props) {
  const [visited, setVisited] = useState(false);
  return <details className="sb-fold" id="option-planner" onToggle={event => {
    if (event.currentTarget.open) setVisited(true);
  }}>
    <summary>{labels[props.locale].section}</summary>
    {visited && <Planner {...props} />}
  </details>;
}

function Planner({ locale, href, values = {}, initialCount = 2, initialRatio = '9:16', onEdit, edited }: Props) {
  const c = labels[locale];
  const [topic, setTopic] = useState(0);
  const [idea, setIdea] = useState('');
  const [sample, setSample] = useState(false);
  const [keep, setKeep] = useState('');
  const [length, setLength] = useState<1 | 2>();
  const [format, setFormat] = useState<Ratio>();
  const [notice, setNotice] = useState('');
  const field = useRef<HTMLTextAreaElement>(null);
  const fallback = useRef<HTMLTextAreaElement>(null);
  const count = length ?? (initialCount === 1 ? 1 : 2);
  const ratio = format ?? initialRatio;
  const project: Project = { locale, subject: idea.trim(), keep: keep.trim(), count, ratio, topic, values };
  const plan = planShots(project);
  const timed = edited?.source === plan.timed ? edited.text : plan.timed;

  function reset() {
    setNotice('');
    if (fallback.current) fallback.current.hidden = true;
  }
  function select(index: number) {
    reset();
    setTopic(index);
    if (sample || !project.subject) {
      setIdea(index ? c.ideas[index][2] : '');
      setSample(index !== 0);
    }
  }
  async function copy(text: string, isBrief: boolean) {
    reset();
    if (!project.subject) {
      field.current?.focus();
      setNotice(c.askPrompt);
      return;
    }
    if (!text.trim()) { setNotice(c.emptyProject); return; }
    try {
      await navigator.clipboard.writeText(text);
      setNotice(isBrief ? c.flash : c.copied);
    } catch {
      const area = fallback.current;
      if (!area) return;
      area.value = text;
      area.hidden = false;
      area.focus();
      area.select();
      setNotice(c.fallback);
    }
  }
  function save() {
    reset();
    if (!timed.trim()) { setNotice(c.emptyProject); return; }
    downloadText(projectText(project, href, plan, timed), 'My-storyboard-' + count * 6 + '-shots.txt');
    setNotice(c.savedHint);
  }
  return <section className="sb-planner" id="customize" onChange={reset}>
    <div className="sb-plan-top">
      <h3>{c.project}</h3>
      <div role="group" className="sb-topics" aria-label={c.project}>
        {c.ideas.map(([name], i) => <button key={i} type="button" aria-pressed={i === topic}
          onClick={() => select(i)}>{name}</button>)}
      </div>
    </div>
    <p>{c.howToCut[topic]}</p>
    {count === 2 && <p>{c.howToJoin[topic]}</p>}
    <p id="sb-approach" aria-live="polite">{c.ideas[topic][1]}</p>
    <div className="sb-plan-row">
      <label>{c.ideaLabel} {sample && <span>{c.sampleText}</span>}
        <textarea id="idea" rows={1} ref={field} maxLength={500} autoComplete="off" aria-describedby="sb-approach"
          placeholder={c.ideas[0][2]} value={idea} onChange={e => { setIdea(e.currentTarget.value); setSample(false); }} />
      </label>
      <label>{c.ratioLabel}
        <select id="canvas-format" value={ratio} onChange={e => setFormat(e.currentTarget.value as Ratio)}>
          <option>16:9</option><option>9:16</option>
        </select>
      </label>
      <label>{c.boardLabel}
        <select id="board-count" value={count} onChange={e => setLength(e.currentTarget.value === '1' ? 1 : 2)}>
          {c.sizes.map((size, i) => <option key={i} value={i + 1}>{size}</option>)}
        </select>
      </label>
    </div>
    <div className="sb-actions">
      {plan.briefs.map((text, i) => <button key={i} type="button" className={i ? 'sb-btn sb-pale' : 'sb-btn'}
        onClick={() => copy(text, true)}>{count === 1 ? c.copyOne : c.copyPair[i]}</button>)}
      <a href={href} target="_blank" rel="noopener noreferrer">{c.launch} ↗</a>
      {project.subject && <>
        {onEdit && <button type="button" className="sb-link" onClick={() => onEdit(plan.timed, count, ratio)}>
          {c.getPrompt} ↑
        </button>}
        <button type="button" className="sb-btn sb-pale" title={c.saveLabel} onClick={save}>{c.saveProject} ↓</button>
      </>}
    </div>
    <textarea aria-label={c.fallback} ref={fallback} readOnly hidden />
    <span role="status">{notice}</span>
    <p className="sb-plan-tip"><strong>{plan.settings}</strong> {c.oneLine} {count === 2 && c.twoLine}</p>
    <details>
      <summary>{c.copyCheck}</summary>
      <p>{c.pasteLine}</p>
      {topic === 1 && <p>{c.performance}</p>}
      <label>{c.sameInput}
        <input id="keep" value={keep} type="text" maxLength={225} autoComplete="off"
          placeholder={c.sameHint} onChange={e => setKeep(e.currentTarget.value)} />
      </label>
      {project.subject ? <>
        {plan.briefs.map((text, i) => <pre key={i} lang="en" tabIndex={0}>{text}</pre>)}
        <button type="button" className="sb-btn" onClick={() => copy(timed, false)}>HappyWan · {c.copyBrief}</button>
        <p>{c.written}</p>
      </> : <p>{c.clipboardHint}</p>}
    </details>
  </section>;
}
