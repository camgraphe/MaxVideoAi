import React from 'react';
import { ArrowUpRight } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import type { ToolMediaKind } from '@/lib/toolbox/catalogue';
import { toolCover, type DirectoryItem, type DirectorySection } from './tool-directory';
import styles from './tools-catalogue.module.css';

type SelectTool = (id: string, kind?: ToolMediaKind) => void;

function DirectoryCover({ tool, first }: { tool: DirectoryItem; first: boolean }) {
  if (tool.id === 'storyboard') {
    return <div className={styles.board} aria-hidden="true">
      {['01', '02', '03', '07'].map((frame, i) => <div key={frame}>
        <Image src={toolCover('tide-' + frame)} alt="" fill sizes="(max-width: 700px) 23vw, (max-width: 1000px) 21vw, (min-width: 1550px) 180px, 12vw"
          fetchPriority={first && i === 0 ? 'high' : undefined} loading={first ? 'eager' : 'lazy'} />
      </div>)}
    </div>;
  }
  const sizes = tool.section === 'finishing' ? '(max-width: 700px) 94px, 140px'
    : tool.section === 'planning' ? '(max-width: 1000px) 45vw, (min-width: 1550px) 360px, 23vw'
    : '(max-width: 700px) 45vw, (max-width: 1100px) 30vw, (min-width: 1550px) 280px, 18vw';
  return <div className={styles.cover}>
    <Image src={tool.art} alt="" fill sizes={sizes} loading={first ? 'eager' : 'lazy'} fetchPriority={first ? 'high' : undefined} />
  </div>;
}

export function ToolDirectoryGrid({ items, section, onSelect, publicHref, opening = false }: {
  items: DirectoryItem[]; section: DirectorySection; onSelect?: SelectTool;
  publicHref?: (tool: DirectoryItem) => string; opening?: boolean;
}) {
  return <ul className={styles.grid} data-group={section}>
    {items.map((tool, i) => {
      const content = <>
        <DirectoryCover tool={tool} first={opening && i === 0} />
        <div className={styles.caption}>
          <div className={styles.name}><h3>{tool.title}</h3><ArrowUpRight size={18} aria-hidden="true" /></div>
          <p>{tool.body}</p>
          {tool.tag ? <span className="sr-only">{tool.tag}</span> : null}
        </div>
      </>;
      const tracking = publicHref ? {
        'data-analytics-event': section === 'editing' ? 'tool_card_click' : 'tool_cta_click',
        'data-analytics-tool-name': section === 'editing' ? tool.id.replace(/-/g, '_') : tool.id,
        'data-analytics-tool-surface': 'public',
        'data-analytics-cta-location': section === 'planning' ? 'tools_hub_workshops' : section === 'editing' ? 'creator_tools_hub' : 'tools_hub_finishing',
      } : {};
      return <li key={tool.key} data-tool={tool.key}>
        {onSelect && section !== 'planning'
          ? <button type="button" className={styles.item} onClick={() => onSelect(tool.id, tool.kind)}>{content}</button>
          : <Link prefetch={false} className={styles.item} href={publicHref ? publicHref(tool) : tool.href} {...tracking}>{content}</Link>}
      </li>;
    })}
  </ul>;
}
