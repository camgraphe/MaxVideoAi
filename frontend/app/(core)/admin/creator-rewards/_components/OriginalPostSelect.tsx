import { useEffect, useState } from 'react';
import { type CreatorAdminDashboard, type CreatorClaim } from '@/lib/creator-rewards-contract';
import { creatorRequest } from '@/lib/creator-rewards-client';

export function OriginalPostSelect({ claim }: { claim: CreatorClaim }) {
  const [originals, setOriginals] = useState<CreatorClaim[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (claim.status === 'approved') return;
    const controller = new AbortController();
    async function read() {
      setError(false);
      setLoading(true);
      try {
        const posts: CreatorClaim[] = [];
        let offset: number | null = 0;
        while (offset !== null) {
          const params = new URLSearchParams({ userId: claim.userId, offset: String(offset) });
          const result: CreatorAdminDashboard = await creatorRequest(
            '/api/admin/creator-rewards?' + params,
            undefined,
            controller.signal,
          );
          posts.push(
            ...result.claims.filter(
              (c) => c.id !== claim.id && !c.originalClaimId && c.status === 'approved',
            ),
          );
          offset = result.nextOffset;
        }
        if (!controller.signal.aborted) setOriginals(posts);
      } catch {
        if (!controller.signal.aborted) setError(true);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void read();
    return () => controller.abort();
  }, [claim.id, claim.userId, claim.status, attempt]);
  if (claim.status === 'approved')
    return (
      <>
        <p>
          Rattachement validé ·{' '}
          {claim.originalClaimId ? 'Reprise de la création ' + claim.originalClaimId : 'Création originale'}
        </p>
        <input type="hidden" name="original" value={claim.originalClaimId || 'new'} />
      </>
    );
  return (
    <div>
      <label>
        Création vérifiée
        <select name="original" required key={attempt + String(loading) + String(error)} defaultValue="">
          <option value="">
            {loading
              ? 'Recherche des originaux…'
              : error
                ? 'Historique indisponible'
                : 'Identifier la création'}
          </option>
          {!loading && !error && (
            <>
              <option value="new">Première publication de cette création</option>
              {originals.map((c) => (
                <option key={c.id} value={c.id}>
                  Reprise de {c.postUrl}
                </option>
              ))}
            </>
          )}
        </select>
      </label>
      {error && (
        <button type="button" onClick={() => setAttempt((v) => v + 1)}>
          Recharger les antécédents
        </button>
      )}
      {claim.originalClaimId && (
        <p>
          Rattachement proposé par le créateur ·{' '}
          {originals.find((c) => c.id === claim.originalClaimId)?.postUrl || claim.originalClaimId}. Vérifie
          d’abord le post original.
        </p>
      )}
    </div>
  );
}
