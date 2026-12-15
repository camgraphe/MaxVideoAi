import Link from 'next/link';
import type { ReactNode } from 'react';
import type { EditorialVersion } from '@/server/editorial/repository';
import type { EditorialPublication } from '@/server/editorial/publication-queue';
import type { listEditorialCorrections } from '@/server/editorial/corrections';
import { ApproveDraftButton } from './ApproveDraftButton';
import { CorrectionForm } from './CorrectionForm.client';
import { PublicationStatusPanel } from './PublicationStatusPanel.client';

type Props = {
  version:EditorialVersion; locale:'en'|'es'|'fr'; latest:number; checked:boolean;
  corrections:Awaited<ReturnType<typeof listEditorialCorrections>>;
  publication:EditorialPublication|null; qaIssue:{attempts:number;message:string|null};
  warnings:{url:string;status:number}[]; children:ReactNode;
};

export function PublicationTools({version,locale,latest,corrections,publication,qaIssue,checked,warnings,children}:Props) {
  const { articleId,version:n,digest,draft } = version;
  const identity = {articleId,version:n,digest};
  const old = latest !== n;
  const publicationEnabled = process.env.EDITORIAL_PUBLICATION_ENABLED === '1';
  const disabledReason = old ? 'Seule la dernière version peut être approuvée.' :
    corrections.length ? 'Relis la prochaine version après correction.' : undefined;
  const locked = publication && ['processing','awaiting-ci','awaiting-deployment','blocked'].includes(publication.status);
  const count = (n:number, label:string, suffix='s')=>n+' '+label+(n>1?suffix:'');
  const failed = !checked && qaIssue.attempts >= 3;
  return <>
    {old && <p className="ar-alert">Version antérieure. <Link prefetch={false} href={`/admin/editorial/${articleId}?version=${latest}&locale=${locale}`}>Ouvrir la version {latest}</Link></p>}
    <details open={Boolean(publication && publication.status!=='published')}>
      <summary>Validation et publication · {checked?'Contrôles réussis':failed?'Contrôles interrompus':'Contrôles incomplets'}</summary>
      {publication ? <PublicationStatusPanel publication={publication}/> : <>
        <p>Relis les trois langues avant d’approuver la version {n}.</p>
        {version.approvedAt && <p className="ar-note">Contenu approuvé. La publication doit encore être autorisée.</p>}
        {publicationEnabled ?
          <ApproveDraftButton {...identity} publish disabledReason={disabledReason ?? (!checked ? 'La publication reste bloquée jusqu’à la réussite des contrôles.' : undefined)}/> : <>
            {!version.approvedAt && <ApproveDraftButton {...identity} disabledReason={disabledReason}/>}
            <p className="ar-note">La publication automatique est désactivée.</p>
          </>}
      </>}
      <p className="ar-note" style={{overflowWrap:'anywhere'}}>Empreinte SHA-256 · {digest}</p>
    </details>
    <details open={corrections.length>0}>
      <summary>Corrections {corrections.length>0 ? '· '+corrections.length : '· Demander une modification'}</summary>
      {corrections.map(({id,detail,created_at})=><div key={id} className="ed-feedback">
        <strong>{detail.locale.toUpperCase()} · {draft.locales[detail.locale].blocks.find(b=>b.id===detail.blockId)?.heading ?? detail.blockId ?? 'Article entier'}</strong>
        <span className="ar-note"> · {new Date(created_at).toLocaleString('fr-FR',{timeZone:'Europe/Madrid'})}</span>
        <p>{detail.message}</p>
      </div>)}
      {old ? <p>Les corrections portent sur la dernière version.</p> : locked ?
        <p>Attends la fin de la publication ou résous son blocage avant de corriger cette version.</p> :
        <CorrectionForm {...identity} locale={locale} queued={publication?.status==='queued'}
          blocks={draft.locales[locale].blocks.map(({id,heading})=>({id,heading}))}/>}
    </details>
    <details open={failed}>
      <summary>Sources et contrôles · {count(draft.sources.length,'source')} · {count(draft.assets.length,'média')} · {draft.research.signals.length} {draft.research.signals.length>1?'signaux':'signal'}</summary>
      {warnings.length>0 && <p className="ar-alert">Sources à vérifier manuellement. {warnings.map(link=>
        <a key={link.url} href={link.url} target="_blank" rel="noopener noreferrer">{new URL(link.url).hostname} ({link.status}) </a>)}</p>}
      {failed && <div className="ar-alert">Arrêt des contrôles après trois tentatives. {qaIssue.message}
        <ApproveDraftButton {...identity} retryChecks disabledReason={disabledReason}/></div>}
      {children}
    </details>
  </>;
}
