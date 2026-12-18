import React, {Fragment, type ReactNode} from 'react';

function safeLink(value: string) {
  if (/^\/(?!\/)/.test(value) && !value.includes('\\')) return value;
  try {
    const url = new URL(value);
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password ? url.href : null;
  } catch {return null;}
}

function inline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*\n]+\*\*|`[^`\n]+`|\[[^\]\n]+\]\([^\s)]+\))/g).map((part,index) => {
    if (part.startsWith('**') && part.endsWith('**')) return <strong key={index}>{part.slice(2,-2)}</strong>;
    if (part.startsWith('`') && part.endsWith('`')) return <code key={index}>{part.slice(1,-1)}</code>;
    const link = /^\[([^\]]+)\]\(([^\s]+)\)$/.exec(part);
    if (link) {
      const href = safeLink(link[2]);
      if (href) return <a key={index} href={href} target={href.startsWith('/') ? undefined : '_blank'} rel="noopener noreferrer">{link[1]}</a>;
    }
    return <Fragment key={index}>{part}</Fragment>;
  });
}

// Narrow conversations cannot fit a wide provider table. Only recognize
// complete, simple pipe tables. Leave code and ambiguous text untouched.
function row(line: string | undefined) {
  const value = line?.trim();
  if (!value?.startsWith('|') || !value.endsWith('|') || value.includes('\\|') || value.includes('`')) return;
  return value.slice(1,-1).split('|').map(cell => cell.trim());
}

function tableHeadings(lines: string[], start: number) {
  const headings = row(lines[start]);
  if (!headings || headings.length < 2 || headings.some(cell => !cell)) return;
  const separator = row(lines[start+1]);
  if (separator?.length !== headings.length || !separator.every(cell => /^:?-{3,}:?$/.test(cell))) return;
  return headings;
}

function compactTable(lines: string[], start: number) {
  const headings = tableHeadings(lines,start);
  if (!headings) return;
  const items: ReactNode[] = [];
  let end = start+2;
  for (; end < lines.length && lines[end].trimStart().startsWith('|'); end++) {
    const cells = row(lines[end]);
    if (cells?.length !== headings.length || cells.some(cell => !cell)) return;
    items.push(<li key={end}>{cells.map((value, i) =>
      <Fragment key={i}>{i > 0 && ' · '}<span>{inline(headings[i])} </span>{inline(value)}</Fragment>
    )}</li>);
  }
  if (items.length) return {end,content:<ul key={start} data-milo-rows="">{items}</ul>};
}

/** A small text renderer: replies remain inert text; no raw HTML or embedded media. */
export function ConversationReply({text, className, compactTables=false}: {text: string; className?: string; compactTables?: boolean}) {
  const lines = text.replace(/\r\n/g,'\n').split('\n');
  const blocks: ReactNode[] = [];
  let index = 0;
  while (index < lines.length) {
    if (!lines[index].trim()) {index++;continue;}
    const key = index;
    if (/^```/.test(lines[index])) {
      index++;
      const code: string[] = [];
      while (index < lines.length && !/^```/.test(lines[index])) code.push(lines[index++]);
      if (index < lines.length) index++;
      blocks.push(<pre key={key}><code>{code.join('\n')}</code></pre>);
      continue;
    }
    if (compactTables) {
      const table = compactTable(lines,index);
      if (table) {blocks.push(table.content);index=table.end;continue;}
    }
    const list = /^(?:[-*] |\d{1,9}\. )/.test(lines[index]);
    if (list) {
      const ordered = /^\d{1,9}\. /.test(lines[index]);
      const pattern = ordered ? /^\d{1,9}\. / : /^[-*] /;
      const items: ReactNode[] = [];
      while (index < lines.length && pattern.test(lines[index])) {
        const line = lines[index++];
        const value = ordered && compactTables ? Number.parseInt(line, 10) : undefined;
        items.push(<li key={index} value={value}>{inline(line.replace(pattern,''))}</li>);
      }
      blocks.push(ordered ? <ol key={key}>{items}</ol> : <ul key={key}>{items}</ul>);
      continue;
    }
    const heading = /^#{1,4}\s+(.+)$/.exec(lines[index]);
    if (heading) {blocks.push(<h3 key={key}>{inline(heading[1])}</h3>);index++;continue;}
    const paragraph = [lines[index++]];
    while (index < lines.length && lines[index].trim() && !/^(?:```|[-*] |\d{1,9}\. |#{1,4}\s)/.test(lines[index])) {
      if (compactTables && tableHeadings(lines,index)) break;
      paragraph.push(lines[index++]);
    }
    blocks.push(<p key={key}>{inline(paragraph.join('\n'))}</p>);
  }
  return <div className={className}>{blocks}</div>;
}
