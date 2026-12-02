'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { AdminSection } from '@/components/admin-system/shell/AdminSection';
import { creatorRequest } from '@/lib/creator-rewards-client';
import {
  CREATOR_REWARD_POLICY as policy,
  type CreatorAdminAction,
  type CreatorAdminDashboard,
} from '@/lib/creator-rewards-contract';
import { CreatorReviewCard } from './CreatorReviewCard';
import styles from './review.module.css';

const api = '/api/admin/creator-rewards';
const usd = (cents: number) => (cents / 100).toLocaleString('fr-FR') + ' $';
export function CreatorReviewQueue() {
  const [offset, setOffset] = useState(0);
  const [userId, setUserId] = useState('');
  const [version, setVersion] = useState(0);
  const [data, setData] = useState<CreatorAdminDashboard | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [postFilter, setPostFilter] = useState('all');
  const page = api + '?' + new URLSearchParams({ offset: String(offset), ...(userId ? { userId } : {}) });
  useEffect(() => {
    const controller = new AbortController();
    setError('');
    setData(null);
    creatorRequest<CreatorAdminDashboard>(page, undefined, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) setData(result);
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(e instanceof Error ? e.message : 'Lecture impossible.');
      });
    return () => controller.abort();
  }, [page, version]);
  async function act(action: CreatorAdminAction) {
    if (busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await creatorRequest(page, action);
      setNotice(
        action.action === 'admit'
          ? 'Admission enregistrée. Le lot de bienvenue apparaît dans le portefeuille du créateur.'
          : 'Décision enregistrée.',
      );
      setVersion((current) => current + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'La demande a échoué.');
    } finally {
      setBusy(false);
    }
  }
  function filterUser(id: string) {
    setUserId(id);
    setOffset(0);
    setPostFilter('all');
  }
  const visible = data?.claims.filter(
    (claim) =>
      postFilter === 'all' ||
      (postFilter === 'recheck' ? Boolean(claim.recheckAt) : claim.status === postFilter),
  );
  return (
    <div className={styles.queue}>
      <div className={styles.actions}>
        <Link href="/fr/createurs">Ouvrir la galerie ↗</Link>
        {userId && (
          <button type="button" onClick={() => filterUser('')}>
            ← Tous les comptes
          </button>
        )}
        <button type="button" onClick={() => setVersion((v) => v + 1)}>
          Actualiser
        </button>
      </div>
      {userId && (
        <p>
          Historique du compte <code>{userId}</code>
        </p>
      )}
      {error && (
        <p role="alert" className={styles.highlight}>
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className={styles.highlight}>
          {notice}
        </p>
      )}
      {!data && !error && <p role="status">Chargement des dossiers…</p>}
      {data && (
        <>
          <AdminSection
            title="Comptes créateurs"
            description={`Une admission crédite le compte de ${usd(policy.welcomeCents)} pour ${policy.welcomeDays} jours. Le pilote prévoit ${policy.admissions} places et ${usd(policy.budgetCents)} de crédits au total.`}
          >
            {!data.members.length && <p>Aucun compte sur cette page.</p>}
            {data.members.map((member) => (
              <article key={member.userId} className={styles.member}>
                <div>
                  <Link href={'/admin/users/' + encodeURIComponent(member.userId)}>
                    {member.verifiedHandles.length ? member.verifiedHandles.join(', ') : member.userId}
                  </Link>
                  <p>
                    {member.admittedAt ? 'Admis' : 'Candidature'} · depuis le{' '}
                    {new Date(member.joinedAt).toLocaleDateString('fr-FR')} ·{' '}
                    {(member.issuedCents / 100).toLocaleString('fr-FR', {
                      style: 'currency',
                      currency: 'USD',
                    })}{' '}
                    attribués · {member.clicks} clics
                  </p>
                </div>
                <div className={styles.actions}>
                  <button type="button" onClick={() => filterUser(member.userId)}>
                    Antécédents
                  </button>
                  {!member.admittedAt && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void act({ action: 'admit', userId: member.userId })}
                    >
                      Admettre et attribuer {usd(policy.welcomeCents)}
                    </button>
                  )}
                </div>
              </article>
            ))}
          </AdminSection>
          <AdminSection
            title="Vérification des publications"
            action={
              <select
                aria-label="Filtrer les publications de cette page"
                value={postFilter}
                onChange={(event) => setPostFilter(event.target.value)}
              >
                <option value="all">Tous les dépôts de la page</option>
                <option value="submitted">À vérifier</option>
                <option value="recheck">Relevé demandé</option>
                <option value="approved">Publiés</option>
                <option value="rejected">Refusés</option>
                <option value="withdrawn">Retirés</option>
              </select>
            }
          >
            {!visible?.length && <p>Aucun dépôt correspondant sur cette page.</p>}
            <div className={styles.cards}>
              {visible?.map((claim) => (
                <CreatorReviewCard
                  key={claim.id + ':' + claim.history.length}
                  claim={claim}
                  member={data.members.find((member) => member.userId === claim.userId)}
                  busy={busy}
                  onAction={act}
                  onFilter={filterUser}
                />
              ))}
            </div>
          </AdminSection>
          <nav className={styles.actions} aria-label="Pages des dossiers">
            {offset > 0 && (
              <button type="button" onClick={() => setOffset(Math.max(0, offset - 50))}>
                Page précédente
              </button>
            )}
            {data.nextOffset !== null && (
              <button type="button" onClick={() => setOffset(data.nextOffset!)}>
                Dossiers suivants →
              </button>
            )}
          </nav>
        </>
      )}
    </div>
  );
}
