'use client';

import Link from 'next/link';
import { useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { AdminDrawer } from '@/components/admin/AdminDrawer.client';
import type { AdminAuditLog } from '@/server/admin-audit';
import {
  type AuditFilters, buildAuditHref, formatActionLabel, formatDateTime, truncateId,
} from '../_lib/admin-audit-helpers';

function record(log: AdminAuditLog, ...keys: string[]) {
  for (const key of keys) {
    const value = log.metadata?.[key];
    if ((typeof value === 'string' && value.trim()) || typeof value === 'number') return String(value);
  }
  return '';
}

export function AuditTable({ logs, filters }: { logs: AdminAuditLog[]; filters: AuditFilters }) {
  const [index, select] = useState(-1);
  const selected = logs[index];
  return <>
    <div className="ad-grid">
      <table aria-label="Interventions">
        <thead><tr>
          <th>Heure de Madrid</th><th>Action</th><th>Admin</th><th>Compte</th><th>Contexte</th><th aria-label="Détail"/>
        </tr></thead>
        <tbody>
          {logs.map((log, i) => <tr key={log.id} data-selectable data-selected={i === index || undefined}
            onClick={event => {
              if (!(event.target as Element).closest('a,button') && !window.getSelection()?.toString()) select(i);
            }}>
            <td><time dateTime={log.createdAt}>{formatDateTime(log.createdAt)}</time></td>
            <td><button type="button" onClick={() => select(i)}><AuditActionBadge action={log.action}/></button></td>
            <td><UserIdentityCell id={log.adminId} email={log.adminEmail}/></td>
            <td>{log.targetUserId ? <UserIdentityCell id={log.targetUserId} email={log.targetEmail}/> : '—'}</td>
            <td><AuditContextCell log={log}/></td>
            <td><button type="button" aria-label={`Intervention n° ${log.id}`} onClick={() => select(i)}><ChevronRight size={15}/></button></td>
          </tr>)}
        </tbody>
      </table>
    </div>
    {selected && <AdminDrawer title={formatActionLabel(selected.action)}
      subtitle={`N° ${selected.id} · ${formatDateTime(selected.createdAt)} · Madrid`}
      previous={index > 0 ? () => select(index - 1) : undefined}
      next={index + 1 < logs.length ? () => select(index + 1) : undefined} onClose={() => select(-1)}>
      <AuditDetails log={selected} filters={filters}/>
    </AdminDrawer>}
  </>;
}

function UserIdentityCell({ id, email }: { id: string; email: string | null }) {
  return <Link href={`/admin/users/${encodeURIComponent(id)}`} prefetch={false}
    className="ad-clip" title={email ? email + ' · ' + id : id}>{email || truncateId(id)}</Link>;
}

function AuditActionBadge({ action }: { action: string }) {
  const tone = ['FORCE_RESYNC_JOB', 'INFRA_COST_ALERT', 'IMPERSONATE_START'].includes(action) ? 'warn'
    : ['IMPERSONATE_STOP', 'mcp_trial_manual_release'].includes(action) ? 'good' : undefined;
  return <span className="ad-dot" data-tone={tone} title={action}>{formatActionLabel(action)}</span>;
}

function AuditContextCell({ log }: { log: AdminAuditLog }) {
  const summary = record(log, 'jobId', 'videoId', 'sectionKey', 'preview', 'reasonCode', 'attemptId') || log.route || '—';
  return <span title={summary} className="ad-clip">{summary}</span>;
}

function AuditDetails({ log, filters }: { log: AdminAuditLog; filters: AuditFilters }) {
  const jobId = record(log, 'jobId', 'videoId');
  const attempt = record(log, 'attemptId');
  return <>
    <dl>
      <dt>Administrateur</dt>
      <dd><UserIdentityCell id={log.adminId} email={log.adminEmail}/>{log.adminEmail && log.adminId}</dd>
      {log.targetUserId && <><dt>Compte concerné</dt>
        <dd><UserIdentityCell id={log.targetUserId} email={log.targetEmail}/>{log.targetEmail && log.targetUserId}</dd></>}
      <dt>Code</dt><dd>{log.action}</dd>
      {log.route && <><dt>Route</dt><dd>{log.route}</dd></>}
      {jobId && <><dt>Génération</dt><dd><Link href={`/admin/jobs?jobId=${encodeURIComponent(jobId)}`}>{jobId}</Link></dd></>}
      {attempt && <><dt>Paiement</dt><dd><Link href={`/admin/checkout-report?range=30d&q=%23${encodeURIComponent(attempt)}`}>N° {attempt} · 30 derniers jours</Link></dd></>}
    </dl>
    <section>
      <h3>Filtrer le journal</h3>
      <div className="ad-filter">
        <Link className="ad-button" href={buildAuditHref(filters, { adminId: log.adminId })}>Cet admin</Link>
        {log.targetUserId && <Link className="ad-button" href={buildAuditHref(filters, { targetUserId: log.targetUserId })}>Ce compte</Link>}
        <Link className="ad-button" href={buildAuditHref(filters, { action: log.action })}>Cette action</Link>
      </div>
    </section>
    {log.metadata && <section>
      <h3>Données de l’intervention</h3>
      <pre className="text-xs whitespace-pre-wrap">{JSON.stringify(log.metadata, null, 2)}</pre>
    </section>}
  </>;
}
