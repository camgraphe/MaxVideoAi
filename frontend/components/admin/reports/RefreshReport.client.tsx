'use client';

import { useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { RefreshCw } from 'lucide-react';

export function RefreshReport() {
  const router = useRouter();
  const [pending,start] = useTransition();
  return <button type="button" className="ad-button" disabled={pending} aria-busy={pending}
    onClick={()=>start(()=>router.refresh())}>
    <RefreshCw size={14} className={pending?'motion-safe:animate-spin':undefined}/>
    {pending?'Actualisation…':'Actualiser'}
  </button>;
}
