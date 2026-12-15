'use client';

import { Rows2, Rows3, Rows4 } from 'lucide-react';
import { updateAdminPreferences, useAdminPreferences } from './admin-preferences.client';

const options = [['dense','Serré',Rows4], ['compact','Compact',Rows3], ['relaxed','Aéré',Rows2]] as const;

export function AdminDensity() {
  const { density } = useAdminPreferences();
  return <div className="ad-switch ad-density" role="group" aria-label="Hauteur des lignes">
    {options.map(([id,label,Icon]) => <button key={id} type="button" title={label} aria-label={label}
      aria-pressed={density === id} onClick={() => updateAdminPreferences({density:id})}>
      <Icon size={15}/>
    </button>)}
  </div>;
}
