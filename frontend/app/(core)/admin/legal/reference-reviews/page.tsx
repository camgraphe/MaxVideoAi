import Link from 'next/link';
import { z } from 'zod';
import { requireAdmin } from '@/server/admin';
import { boundedRead } from '@/server/admin-overview-read';
import { reviewPage, selectedReferenceReview, referenceJobPreview } from '@/server/reference-rights-review';
import { hasReferenceRights } from '@/server/reference-rights';
import { AdminDensity } from '@/components/admin/AdminDensity.client';
import { AuditMedia } from '@/components/admin/job-audit/AuditMedia.client';
import { path, labels } from './_lib/review';
import { ReviewForm } from './_components/ReviewForm.client';
import { ReviewHistory } from './_components/ReviewHistory';

export const metadata = { title: 'Droits des médias' };
export const dynamic = 'force-dynamic';
const id = z.string().uuid();

export default async function ReferenceReviews({searchParams}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireAdmin();
  const params = await searchParams;
  const value = (key: string) => typeof params[key] === 'string' ? params[key].trim() : '';
  const user = id.safeParse(value('user')).data;
  const event = id.safeParse(value('event')).data;
  const q = value('q').slice(0,160);
  const [page, accepted, selected] = await Promise.all([
    boundedRead(() => reviewPage(user ?? null, q, Number(params.page)), 5500),
    user ? boundedRead(() => hasReferenceRights(user), 4500) : null,
    user && event ? boundedRead(() => selectedReferenceReview(user,event), 4500) : null,
  ]);
  const job = selected?.job_id || (!event && value('job').slice(0,200)) || '';
  const preview = user && job ? await boundedRead(() => referenceJobPreview(user,job), 4000) : null;
  return <section className="ar-report">
    <header className="ad-heading">
      <h1>Droits des médias</h1>
      <div className="ar-title-actions">
        {user && <Link className="ad-button" href={path}>Dossiers ouverts</Link>}
        <Link className="ad-button" href="/admin/moderation">Modération</Link>
        <AdminDensity/>
      </div>
    </header>
    <form key={user} action={path} method="get" className="ad-filter">
      <input className="ad-input flex-1 max-w-md" name="user" defaultValue={value('user')} required
        aria-label="Identifiant du compte" placeholder="Ouvrir un compte par son identifiant"/>
      <button className="ad-button">Ouvrir</button>
    </form>
    {value('user') && !user && <p role="alert" className="ar-alert mt-3">Identifiant de compte incorrect.</p>}
    {user && <div className="ar-two mt-6">
      <section>
        <h2>Compte et référence</h2>
        <Link className="text-sm break-all" href={'/admin/users/'+user}>{user} →</Link>
        <p className="my-3 text-sm">Engagement sur les droits de référence · {accepted === null ? 'Indisponible' : accepted ? 'Enregistré' : 'Non enregistré'}</p>
        {selected ? <p className="ar-note mb-3">{selected.case_ref} · {labels[selected.kind]}</p> : null}
        {event && !selected && <p role="alert" className="ar-alert">Ce dossier est introuvable pour ce compte.</p>}
        {preview ? <AuditMedia key={preview.jobId} job={preview}/> : job ? <p className="ar-note">Aperçu indisponible pour ce compte.</p> : null}
      </section>
      {(!event || selected) && <ReviewForm key={[user,event,job].join('-')} userId={user} initial={{
        kind: selected?.kind.startsWith('rights_') || (!selected && job) ? 'rights_requested' : 'identity_requested',
        caseRef:selected?.case_ref ?? '', jobId:job, assetId:selected?.asset_id ?? '',
      }}/>}
    </div>}
    <ReviewHistory page={page} q={q} user={user} job={event ? undefined : job} event={event}/>
  </section>;
}
