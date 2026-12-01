import { randomUUID } from 'node:crypto';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { requireAdmin } from '@/server/admin';
import { listOpenReferenceReviews, listReferenceReviews, recordReferenceReview, reviewKinds } from '@/server/reference-rights-review';
import { hasReferenceRights } from '@/server/reference-rights';

export const dynamic = 'force-dynamic';
const path = '/admin/legal/reference-reviews';
const labels = {
  identity_requested: 'Identity check requested', identity_verified: 'Identity evidence verified', identity_rejected: 'Identity evidence rejected',
  rights_requested: 'Authorization requested', rights_verified: 'Authorization verified', rights_disputed: 'Rights disputed',
};

async function record(form: FormData) {
  'use server';
  const admin = await requireAdmin();
  const userId = z.string().uuid().parse(form.get('userId'));
  let ok = false;
  try {
    ok = await recordReferenceReview(admin, {
      userId, eventId: form.get('eventId'), kind: form.get('kind'), caseRef: form.get('caseRef'),
      jobId: form.get('jobId') || null, assetId: form.get('assetId') || null,
    });
  } catch (error) { if (!(error instanceof z.ZodError)) throw error; }
  redirect(path + '?user=' + userId + '&result=' + (ok ? 'saved' : 'invalid'));
}

export default async function ReferenceReviews({ searchParams }: { searchParams: Promise<{user?: string; result?: string; event?: string}> }) {
  await requireAdmin();
  const { user, result, event } = await searchParams;
  const owner = z.string().uuid().safeParse(user);
  const pending = user ? [] : await listOpenReferenceReviews();
  const records = owner.success ? await listReferenceReviews(owner.data) : [];
  const selected = records.find(row => row.event_id === event);
  const accepted = owner.success && await hasReferenceRights(owner.data);
  const inputStyle = 'block w-full rounded border border-border bg-bg p-2';
  return <main className="mx-auto max-w-3xl space-y-6 p-6">
    <h1 className="text-2xl font-semibold">Reference rights reviews</h1>
    <form action={path} className="flex items-end gap-3">
      <label className="grow">Account ID<input required className={inputStyle} name="user" defaultValue={user} /></label>
      <button className="rounded border px-3 py-2">Look up</button>
    </form>
    {!user && <section><h2 className="text-lg font-semibold">Open reviews</h2>
      {pending.length ? <ul>{pending.map(item => <li key={item.event_id} className="border-t py-2">
        <a className="underline" href={path + '?user=' + item.user_id + '&event=' + item.event_id}>{item.case_ref}</a> · {labels[item.kind as keyof typeof labels]} · {item.recorded_at.toISOString()}
      </li>)}</ul> : <p>No open reviews.</p>}
    </section>}
    {user && !owner.success && <p role="alert">Enter a valid account ID.</p>}
    {owner.success && <>
      <p>Reference commitment on file: {accepted ? 'Yes' : 'No'}</p>
      <form action={record} className="space-y-3">
        <input hidden name="userId" value={owner.data} readOnly /><input hidden name="eventId" value={randomUUID()} readOnly />
        <label className="block">Review event<select name="kind" className={inputStyle}>{reviewKinds.map(kind => <option key={kind} value={kind}>{labels[kind]}</option>)}</select></label>
        <label className="block">Private case or evidence ID<input name="caseRef" defaultValue={selected?.case_ref} required maxLength={120} className={inputStyle} /></label>
        <p className="text-sm">Keep documents in the restricted case file. Record its identifier here. For a rights review, identify the account’s generation or media asset.</p>
        <label className="block">Generation ID<input name="jobId" defaultValue={selected?.job_id ?? ''} maxLength={200} className={inputStyle} /></label>
        <label className="block">Media asset ID<input name="assetId" defaultValue={selected?.asset_id ?? ''} className={inputStyle} /></label>
        <button className="rounded border px-4 py-2">Record review</button>
      </form>
      {result === 'saved' && <p role="status">Review recorded.</p>}
      {result === 'invalid' && <p role="alert">Check the case ID and confirm the account owns the supplied generation or asset.</p>}
      <h2 className="text-lg font-semibold">Recent events</h2>
      <ul>{records.map(row => <li key={row.event_id} className="border-t py-2">
        {row.recorded_at.toISOString()} · {labels[row.kind as keyof typeof labels]} · {row.case_ref} {row.job_id} {row.asset_id}
      </li>)}</ul>
    </>}
  </main>;
}
