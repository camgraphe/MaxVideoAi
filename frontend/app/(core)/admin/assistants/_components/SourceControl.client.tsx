'use client';

import {useState} from 'react';
import type {MiloSources,SourceSetting} from '@/server/admin-assistant-review/milo-sources';

type Props={setting:MiloSources['settings'][number]; name:string; canManage:boolean};

export function SourceControl({setting,name,canManage}:Props) {
  const [saved,setSaved]=useState<SourceSetting|null>(null);
  const [pending,setPending]=useState(false);
  const [failed,setFailed]=useState(false);
  const current=saved && saved.revision>setting.revision ? saved : setting;
  const disabled=!canManage || !setting.configured;
  async function change() {
    if (pending || disabled || failed) return;
    setPending(true);
    try {
      const expected={kind:setting.kind,revision:current.revision,enabled:!current.enabled};
      const response=await fetch('/api/admin/assistants/review',{
        method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',
        body:JSON.stringify({action:'configure_source',...expected}),
      });
      if (!response.ok) throw new Error('Save not confirmed');
      const result=(await response.json()).setting;
      if (result?.kind!==expected.kind || result.enabled!==expected.enabled ||
          result.revision!==expected.revision+1) throw new Error('Unexpected revision');
      setSaved(result);
    } catch { setFailed(true); }
    finally { setPending(false); }
  }
  return <div>
    <dt>{name}</dt>
    <dd>
      {failed ? <span role="alert">État à vérifier. <button className="ad-button" type="button" onClick={()=>window.location.reload()}>Actualiser</button></span> :
        <button type="button" className="ad-button" role="switch" aria-label={name}
          aria-checked={!disabled && current.enabled} aria-busy={pending}
          title={disabled?'Indisponible sur ce déploiement':(current.enabled?'Désactiver ':'Activer ')+name+' pour tous les utilisateurs'}
          onClick={()=>void change()} disabled={pending||disabled}>
          <span aria-hidden style={{display:'inline-block',width:7,height:7,borderRadius:'50%',
            background:disabled || !current.enabled ? 'var(--ad-muted)' : 'var(--success, #218059)'}}/>
          {disabled?'Indisponible':pending?'En cours…':current.enabled?'Activé':'Désactivé'}
        </button>}
    </dd>
  </div>;
}
