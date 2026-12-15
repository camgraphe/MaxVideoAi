'use client';
import { useRouter } from 'next/navigation';

export function VersionPicker({ versions,articleId,current,locale }:{
  versions:number[]; articleId:string; current:number; locale:string;
}) {
  const router = useRouter();
  return <select className="ad-input" aria-label="Version de l’article" value={current} disabled={versions.length < 2}
    onChange={event=>router.push(`/admin/editorial/${articleId}?version=${event.target.value}&locale=${locale}`)}>
    {versions.map((n,index)=><option key={n} value={n}>Version {n}{index===0 && versions.length>1?' · dernière':''}</option>)}
  </select>;
}
