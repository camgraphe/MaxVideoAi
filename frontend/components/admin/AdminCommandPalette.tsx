'use client';

import { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, CornerDownLeft, Search, X } from 'lucide-react';
import Link from 'next/link';
import { useAccessibleModal } from '@/components/ui/useAccessibleModal';
import { ADMIN_ARCHIVE, type AdminNavGroup } from '@/lib/admin/navigation';
import { adminCommands } from '@/lib/admin/commands';
import { AdminToolIcon } from './AdminToolIcon';

export function AdminCommandPalette({ onClose, navGroups }: { onClose: () => void; navGroups: AdminNavGroup[] }) {
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const list = useRef<HTMLDivElement>(null);
  const { dialogRef, onDialogKeyDown } = useAccessibleModal({ onClose });
  const commands = adminCommands(query, [...navGroups.flatMap(group => group.items), ADMIN_ARCHIVE]);
  useEffect(() => { list.current?.children[active]?.scrollIntoView?.({ block: 'nearest' }); }, [active, query]);
  return <div className="ad-search-mask" onMouseDown={event => {
    if (event.target === event.currentTarget) onClose();
  }}>
    <div role="dialog" aria-modal="true" tabIndex={-1} aria-label="Recherche rapide" className="ad-palette"
      ref={dialogRef} onKeyDown={onDialogKeyDown}>
      <div className="ad-palette-input">
        <Search size={19}/>
        <input data-modal-initial-focus="true" autoComplete="off" maxLength={200} aria-label="Recherche rapide"
          placeholder="Page, tâche, e-mail, génération ou reçu" value={query} role="combobox"
          aria-expanded="true" aria-controls="admin-results" aria-activedescendant={commands.length ? `admin-option-${active}` : undefined}
          onChange={event => { setQuery(event.target.value); setActive(0); }}
          onKeyDown={event => {
            if (event.nativeEvent.isComposing || !commands.length) return;
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
              event.preventDefault();
              setActive((active + (event.key === 'ArrowDown' ? 1 : -1) + commands.length) % commands.length);
            } else if (event.key === 'Enter') {
              event.preventDefault();
              (list.current?.children[active] as HTMLAnchorElement | undefined)?.click();
            }
          }}/>
        <button type="button" aria-label="Fermer la recherche" onClick={onClose}><X size={17}/></button>
      </div>
      <div id="admin-results" ref={list} role="listbox" aria-label="Résultats">
        {commands.map((command, i) => <Link key={command.href} id={`admin-option-${i}`} role="option"
          tabIndex={-1} aria-selected={i === active} href={command.href} prefetch={false} onMouseMove={() => setActive(i)} onClick={onClose}>
          <AdminToolIcon name={command.icon}/><span>{command.label}</span><small>{command.group}</small>
        </Link>)}
      </div>
      <footer><ArrowUp size={13}/><ArrowDown size={13}/> Parcourir <CornerDownLeft size={13}/> Ouvrir <span>Échap pour fermer</span></footer>
    </div>
  </div>;
}
