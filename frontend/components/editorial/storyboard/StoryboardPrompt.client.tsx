'use client';

import React, { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type { EditorialBlock } from '@/lib/editorial/schema';
import labels from './prompt-copy.json';
import { ProjectPlanner } from './ProjectPlanner.client';
import timings from './prompt-templates.json';
import {
  downloadText, promptParts, promptText, timingRows, videoTemplate,
  type Boards, type Language, type Prompt, type Ratio, type Slot, type Values,
} from './prompt-model';

type Plan = { text: string; count: 1 | 2; ratio: Ratio };
type FieldState = {
  values: Values; change: (key: Slot, value: string) => void;
  count: Boards; ratio: Ratio; setCount: (v: Boards) => void; setRatio: (v: Ratio) => void;
  drafts: Map<string, string>; changeDraft: (source: string, text: string) => void;
  plan?: Plan; editPlan: (text: string, count: 1 | 2, ratio: Ratio) => void;
};
const Fields = createContext<FieldState | null>(null);

/** Edits stay on the open page. The three prompts use the same local values. */
export function StoryboardFields({ children }: { children: ReactNode }) {
  const [values, setValues] = useState<Values>({});
  useEffect(() => {
    // Open the target notes even when the fragment already matches the URL.
    const reveal = (hash: string) => {
      if (!hash.startsWith('#')) return;
      const target = document.getElementById(hash.slice(1));
      if (!target?.closest('.sb-article')) return;
      const fold = target.closest('details');
      if (!fold || fold.open) return;
      fold.open = true;
      requestAnimationFrame(() => target.scrollIntoView({ block: 'start', behavior: 'instant' }));
    };
    const follow = (event: MouseEvent) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
      const link = event.target instanceof Element && event.target.closest('.sb-article a[href^="#"]');
      if (link) reveal(link.getAttribute('href') || '');
    };
    const jump = () => reveal(location.hash);
    jump();
    window.addEventListener('hashchange', jump);
    document.addEventListener('click', follow);
    return () => {
      window.removeEventListener('hashchange', jump);
      document.removeEventListener('click', follow);
    };
  }, []);
  const [count, setCount] = useState<Boards>(2);
  const [ratio, setRatio] = useState<Ratio>('9:16');
  const [plan, setPlan] = useState<Plan>();
  const [drafts, setDrafts] = useState<Map<string, string>>(() => new Map());
  function changeDraft(source: string, text: string) {
    setDrafts(previous => new Map(previous).set(source, text));
  }
  function editPlan(text: string, size: 1 | 2, shape: Ratio) {
    setCount(size);
    setRatio(shape);
    setPlan({ text, count: size, ratio: shape });
  }
  function change(key: Slot, value: string) {
    setValues(previous => ({ ...previous, [key]: value.replace(/\s+/gu, ' ').trim() }));
  }
  const state = { values, change, count, ratio, setCount, setRatio, plan, editPlan, drafts, changeDraft };
  return <Fields.Provider value={state}>{children}</Fields.Provider>;
}

export function PlannerWithInputs({ locale, href }: { locale: Language; href: string }) {
  const { values, count, ratio, editPlan, plan, drafts } = useContext(Fields)!;
  const edited = plan && drafts.has(plan.text) ? { source: plan.text, text: drafts.get(plan.text)! } : undefined;
  return <ProjectPlanner locale={locale} href={href} values={values} initialCount={count}
    initialRatio={ratio} edited={edited} onEdit={editPlan} />;
}

function Reference({ slot, hint }: { slot: Slot; hint: string }) {
  const fields = useContext(Fields);
  const el = useRef<HTMLSpanElement>(null);
  const value = fields?.values[slot];
  // Leave the active text node to the browser so typing never moves the caret.
  useEffect(() => {
    const node = el.current;
    if (node && node !== document.activeElement) node.textContent = value || hint;
  }, [value, hint]);
  return <span ref={el} role="textbox" aria-label={hint.slice(1, -1)} tabIndex={0}
    data-slot={slot} data-hint={hint} className={value ? 'sb-slot sb-filled' : 'sb-slot'}
    contentEditable="plaintext-only" suppressContentEditableWarning
    onFocus={event => { if (!value) event.currentTarget.textContent = ''; }}
    onInput={event => fields?.change(slot, event.currentTarget.textContent || '')}
    onBlur={event => { event.currentTarget.textContent = value || hint; }}
    onKeyDown={event => {
      if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
        event.preventDefault();
        event.currentTarget.blur();
      }
    }}>{hint}</span>;
}

function CopyButton({ label, text, locale, select }: {
  label: string; text: string; locale: Language; select: () => void;
}) {
  const [notice, setNotice] = useState<{ text: string; label: string } | null>(null);
  useEffect(() => {
    if (!notice) return;
    const timeout = window.setTimeout(() => setNotice(null), 2200);
    return () => window.clearTimeout(timeout);
  }, [notice]);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setNotice({ text, label: labels[locale].copied });
    } catch {
      select();
      setNotice({ text, label: labels[locale].fallback });
    }
  }
  return <button type="button" className="sb-prompt-button" onClick={copy} aria-live="polite">
    {notice?.text === text ? notice.label : label}
  </button>;
}

type PromptProps = {
  id: string; template: string; locale: Language; heading?: string; note?: string; controls?: ReactNode;
};

export function StoryboardPrompt({ template, id, locale, heading, note, controls }: PromptProps) {
  const { values = {} } = useContext(Fields) ?? {};
  const output = useRef<HTMLPreElement>(null);
  const c = labels[locale];
  const label = id === 'starter' ? c.mytext : id === 'second-brief' ? c.mytext2 : c.copy;
  function select() {
    const selection = window.getSelection();
    if (!selection || !output.current) return;
    const range = document.createRange();
    range.selectNodeContents(output.current);
    selection.removeAllRanges();
    selection.addRange(range);
  }
  return <div className="sb-procedure">
    <div className="sb-recipe">
      {heading && <div className="sb-prompt-caption"><h3>{heading}</h3>{controls}</div>}
      <pre ref={output} tabIndex={0} data-prompt={id}>
        {promptParts(id, template).map(({ text, slot }) =>
          slot ? <Reference key={slot} slot={slot} hint={text} /> : text)}
      </pre>
      <CopyButton text={promptText(id, template, values)} label={label} locale={locale} select={select} />
    </div>
    {note && <p className="sb-prompt-note">{note}</p>}
  </div>;
}

function Picker<T extends number | string>({ label, options, value, change, hideLabel }: {
  label: string; options: readonly T[]; value: T; change: (next: T) => void; hideLabel?: boolean;
}) {
  return <div className="sb-prompt-picker" role="group" aria-label={label}>
    {!hideLabel && <span>{label}</span>}
    {options.map(option => <button key={option} type="button" aria-pressed={option === value}
      onClick={() => change(option)}>{option}</button>)}
  </div>;
}

function TimingEditor({ locale, count }: { locale: Language; count: Boards }) {
  const c = labels[locale];
  const textarea = useRef<HTMLTextAreaElement>(null);
  const [forms, setForms] = useState(timings);
  const [mode, setMode] = useState(0);
  const [open, setOpen] = useState(false);
  const { plan, drafts, changeDraft } = useContext(Fields)!;
  const names = [c.m1, c.m2];
  if (plan) names.push(c.project + ' · ' + plan.count * 6 + ' · ' + plan.ratio);
  const isProject = mode === 2 && plan;
  const value = isProject ? (drafts.get(plan.text) ?? plan.text) : forms[mode];
  const length = isProject ? plan.count : mode + 1;
  useEffect(() => {
    if (!plan) return;
    setOpen(true);
    setMode(2);
    const frame = requestAnimationFrame(() => {
      textarea.current?.focus({ preventScroll: true });
      textarea.current?.closest('#own')?.scrollIntoView({ block: 'start', behavior: 'instant' });
    });
    return () => cancelAnimationFrame(frame);
  }, [plan]);
  return <>
    <div className="sb-prompt-shortcut" hidden={count === 3}>
      <button type="button" onClick={() => {
        if (!open && !isProject) setMode(count - 1);
        setOpen(!open);
      }} aria-expanded={open} aria-controls="own">{c.editor} {open ? '↑' : '↓'}</button>
    </div>
    <div className="sb-timing-editor" id="own" hidden={!open || count === 3}>
      <div className="sb-prompt-caption">
        <label htmlFor="sb-timing-text">{c.templateTitle}</label>
        <Picker label={c.switchGrid} options={names} value={names[mode]} change={name => setMode(names.indexOf(name))} hideLabel />
      </div>
      <textarea ref={textarea} id="sb-timing-text" rows={12} lang="en" spellCheck={false} value={value}
        onChange={event => {
          const text = event.currentTarget.value;
          if (isProject) changeDraft(plan.text, text);
          else setForms(previous => previous.map((form, index) => mode === index ? text : form));
        }} />
      <div className="sb-timing-actions">
        <CopyButton label={c.copyBrief} text={value} locale={locale} select={() => textarea.current?.select()} />
        <button type="button" className="sb-prompt-button"
          onClick={() => downloadText(value, 'HappyWan-' + length * 6 + '-shots.txt')}>{c.downloadBrief} ↓</button>
      </div>
      <p className="sb-prompt-note">{c.templateHint}</p>
    </div>
  </>;
}

export function StoryboardBridge({ blocks, locale }: { blocks: EditorialBlock[]; locale: Language }) {
  const { count, setCount, ratio, setRatio, values } = useContext(Fields)!;
  const c = labels[locale];
  const clock = blocks.find(block => block.id === 'clock');
  const chart = blocks.find(block => block.id === 'board-times');
  const bridge = blocks.find(block => block.id === 'bridge');
  if (clock?.type !== 'text' || chart?.type !== 'comparison' || bridge?.type !== 'prompt') return null;
  const rows = timingRows(count, locale, chart.rows);
  const table = [chart.columns, ...rows];
  const summary = c.names[count - 1] + ' · ' + ratio + ' · ' + count * 10 + ' s';
  const full = clock.paragraphs[0].text || '';
  const instructions = count === 1 ? c.justOne : count === 2 ? full.replace(' ' + c.plusOne, '') : full;
  const template = videoTemplate(bridge.template, count, ratio, locale);
  function save() {
    const lines = [c.title, summary];
    const prompts = blocks.filter((block): block is Prompt => block.type === 'prompt' &&
      (block.id === 'starter' || block.id === 'bridge' || (block.id === 'second-brief' && count > 1)));
    for (const prompt of prompts) {
      const current = prompt.id === 'bridge' ? template : prompt.template;
      lines.push('', prompt.heading, promptText(prompt.id, current, values), prompt.note);
    }
    if (count === 3) lines.push(c.warning);
    lines.push('', ...table.map(row => row.join('   /   ')));
    for (const block of blocks) {
      if (block.type !== 'text' || !['models', 'maker'].includes(block.id)) continue;
      lines.push('', block.heading);
      for (const paragraph of block.paragraphs) {
        for (const span of paragraph.spans ?? []) {
          if (span.href) lines.push(span.text + '   ' + new URL(span.href, 'https://maxvideoai.com').href);
        }
      }
    }
    downloadText(lines.join('\n'), 'Storyboard-' + locale.toUpperCase() + '-custom.txt');
  }
  return <section id="bridge" className="sb-chapter sb-bridge">
    <div className="sb-clock">
      <span className="sb-number">03</span>
      <h2>{clock.heading}</h2>
      <p>{instructions}</p>
      <p className="sb-clock-hint">{count === 1 ? c.oneHint : c.hint}</p>
      <div className="sb-timing-options">
        <p aria-live="polite">{summary}</p>
        <Picker<Ratio> label={c.ratioLabel} options={['9:16', '16:9']} value={ratio} change={setRatio} hideLabel />
      </div>
      <table className="sb-clock-table" aria-label={c.names[count - 1]}>
        <thead><tr>{chart.columns.map(column => <th key={column} scope="col">{column}</th>)}</tr></thead>
        <tbody>{rows.map(row => <tr key={row[0]}>{row.map((cell, index) =>
          <td key={chart.columns[index]}>{cell}</td>)}</tr>)}</tbody>
      </table>
    </div>
    <StoryboardPrompt id="bridge" heading={bridge.heading} note={bridge.note} locale={locale} template={template}
      controls={<Picker<Boards> label={c.count} options={[1, 2, 3]} value={count} change={setCount} />} />
    <TimingEditor locale={locale} count={count} />
    {count === 3 && <small className="sb-third-note">{c.warning}</small>}
    <div className="sb-export">
      <button type="button" className="sb-prompt-button" onClick={save}>{c.download} ↓</button>
      <small>{c.save}</small>
    </div>
  </section>;
}
