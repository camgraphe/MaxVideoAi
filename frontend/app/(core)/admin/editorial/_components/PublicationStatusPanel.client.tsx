'use client';
import { ApproveDraftButton } from './ApproveDraftButton';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import type { EditorialPublication } from '@/server/editorial/publication-queue';

const labels = {
  queued:'La demande est enregistrée. Le service de publication la traitera à sa prochaine exécution.',
  processing:'Préparation de la publication…',
  'awaiting-ci':'Vérification du site et des trois langues…',
  'awaiting-deployment':'Déploiement en cours. Les pages publiques restent à vérifier.',
  published:'Article publié et pages publiques vérifiées.',
  blocked:'Un problème technique bloque la publication.',
  cancelled:'Publication annulée.',
};

export function PublicationStatusPanel({publication:p}:{publication:EditorialPublication}) {
  const router = useRouter();
  useEffect(()=>{
    if (['published','blocked','cancelled'].includes(p.status)) return;
    const timer = setInterval(()=>{if (!document.hidden) router.refresh();},15000);
    return ()=>clearInterval(timer);
  },[p.status,router]);
  return <section aria-live="polite">
    <p>{labels[p.status]}</p>
    {p.error && <p className="ar-alert">{p.error}</p>}
    {p.status==='published' && p.receipt.urls?.map((url,i)=>
      <a key={url} href={url} target="_blank" rel="noopener noreferrer" className="mr-4 inline-block underline">Lire en {['anglais','français','espagnol'][i]}</a>)}
    {p.status==='blocked' && <ApproveDraftButton articleId={p.articleId} version={p.version} digest={p.digest} retryPublication/>}
  </section>;
}
