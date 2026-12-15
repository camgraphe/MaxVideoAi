'use client';

import Link from 'next/link';
import { useState } from 'react';
import { ArrowRight, Download, Search, Star } from 'lucide-react';
import { ADMIN_DIRECTORY, ADMIN_TOOLS, canPinAdminTool, matchesAdminTool } from '@/lib/admin/navigation';
import { AdminToolIcon } from '@/components/admin/AdminToolIcon';
import { toggleAdminPin, useAdminPreferences } from '@/components/admin/admin-preferences.client';

export function ToolDirectory({diagnostics}: {diagnostics: boolean}) {
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState('');
  const { pinned } = useAdminPreferences();
  const groups = ADMIN_DIRECTORY.filter(section => !group || group === section.id).map(section => ({
    ...section, items: section.tools.flatMap(id => ADMIN_TOOLS.find(item => item.id === id && (diagnostics || id !== 'diagnostic') && matchesAdminTool(item, query)) ?? []),
  })).filter(section => section.items.length);
  return <>
    <div className="ad-directory-filter">
      <label><Search size={16}/><input aria-label="Chercher une page ou une action" placeholder="Chercher une page ou une action"
        type="search" value={query} onChange={event => setQuery(event.target.value)}/></label>
      <select aria-label="Rubrique" value={group} onChange={event => setGroup(event.target.value)}>
        <option value="">Toutes les rubriques</option>
        {ADMIN_DIRECTORY.map(section => <option value={section.id} key={section.id}>{section.title}</option>)}
      </select>
    </div>
    {!groups.length ? <p role="status">Aucune action trouvée. <button type="button" className="underline" onClick={() => {
      setQuery(''); setGroup('');
    }}>Réinitialiser</button></p> : null}
    <div className="ad-directory">
      {groups.map(section => <section key={section.id}>
        <h2><AdminToolIcon name={section.icon}/>{section.title}</h2>
        {section.items.map(item => {
          const saved = pinned.includes(item.id);
          const title = saved ? 'Retirer des favoris' : 'Ajouter aux favoris';
          return <div className="ad-tool" key={item.id}>
            {item.download ? <a href={item.href} download>{item.task}<Download size={14}/></a> :
              <Link prefetch={false} href={item.href}>{item.task}<ArrowRight size={14}/></Link>}
            {canPinAdminTool(item) ? <button type="button" aria-label={`${title} · ${item.label}`} title={title}
              aria-pressed={saved} onClick={() => toggleAdminPin(item.id)}>
              <Star size={15} strokeWidth={1.6} fill={saved ? 'currentColor' : 'none'}/>
            </button> : null}
          </div>;
        })}
      </section>)}
    </div>
  </>;
}
