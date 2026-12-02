'use client';

import Link from 'next/link';
import {
  ArrowDown,
  CheckCircle2,
  ChevronDown,
  CircleAlert,
  CornerDownLeft,
  Link2,
  LoaderCircle,
  LockKeyhole,
  RefreshCw,
  Send,
  Video,
} from 'lucide-react';
import { useState, useCallback, useEffect, useRef, type FormEvent } from 'react';
import {
  CREATOR_REWARD_POLICY,
  type CreatorAction,
  type CreatorDashboard,
} from '@/lib/creator-rewards-contract';
import { parseCreatorPostUrl, tikTokShareUrl } from '@/lib/creator-post-url';
import { creatorRequest, CreatorRequestError } from '@/lib/creator-rewards-client';
import { platformNames } from '../_lib/gallery';
import { creditAmount } from '../_lib/program-estimate';
import { CreatorAccess } from './CreatorAccess';
import { CreatorAccount } from './CreatorAccount';
import { PostHistory, WalletLots } from './CreatorHistory';
import ui from './espace.module.css';

const api = '/api/creator-rewards';

function bonusNotice(previous: CreatorDashboard, current: CreatorDashboard, postId: string) {
  const post = current.claims.find((claim) => claim.id === postId);
  if (!post || post.status !== 'approved') return 'Le suivi de ta publication a été actualisé.';
  if (post.recheckAt) return 'Ta demande de vérification a été enregistrée.';
  const known = new Set(previous.lots.map((lot) => lot.claimId));
  const added = current.lots
    .filter((lot) => lot.kind === 'bonus' && lot.postId === postId && !known.has(lot.claimId))
    .reduce((sum, lot) => sum + lot.amountCents, 0);
  if (added > 0) return `Ton portefeuille a reçu ${creditAmount(added)} de bonus de vues supplémentaires.`;
  return 'Vérification terminée. Aucun crédit supplémentaire attribué.';
}

export function CreatorSpace({ submit }: { submit: boolean }) {
  const [data, setData] = useState<CreatorDashboard | null>(null);
  const [guest, setGuest] = useState(false);
  const [actionName, setActionName] = useState<CreatorAction['action'] | null>(null);
  const busy = actionName !== null;
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [postUrl, setPostUrl] = useState('');
  const [originalClaimId, setOriginalClaimId] = useState('');
  const [proofNote, setProofNote] = useState('');
  const [version, setVersion] = useState(0);
  const [origin, setOrigin] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const readId = useRef(0);
  const actionInFlight = useRef(false);
  const authenticated = Boolean(data && !guest);
  const onError = useCallback((e: unknown) => {
    if (e instanceof CreatorRequestError && e.status === 401) {
      setGuest(true);
      setData(null);
    } else {
      setError(e instanceof Error ? e.message : 'La demande a échoué. Réessaie dans un instant.');
    }
  }, []);
  useEffect(() => {
    if (actionInFlight.current) return;
    const controller = new AbortController();
    const id = ++readId.current;
    const current = () => !controller.signal.aborted && id === readId.current;
    setRefreshing(true);
    setOrigin(window.location.origin);
    setError('');
    setGuest(false);
    creatorRequest<CreatorDashboard>(api, undefined, controller.signal)
      .then((result) => {
        if (current()) setData(result);
      })
      .catch((e) => {
        if (current()) onError(e);
      })
      .finally(() => {
        if (current()) setRefreshing(false);
      });
    return () => controller.abort();
  }, [onError, version]);
  useEffect(() => {
    if (!authenticated || busy) return;
    let lastRefresh = 0;
    const refreshVisibleAccount = () => {
      if (document.visibilityState !== 'visible' || Date.now() - lastRefresh < 1000) return;
      lastRefresh = Date.now();
      setVersion((v) => v + 1);
    };
    window.addEventListener('focus', refreshVisibleAccount);
    document.addEventListener('visibilitychange', refreshVisibleAccount);
    return () => {
      window.removeEventListener('focus', refreshVisibleAccount);
      document.removeEventListener('visibilitychange', refreshVisibleAccount);
    };
  }, [authenticated, busy]);
  async function act(action: CreatorAction, success: string) {
    if (actionInFlight.current) return false;
    actionInFlight.current = true;
    // A read started before this mutation must not replace the resulting balance or status.
    readId.current++;
    setRefreshing(false);
    setActionName(action.action);
    setNotice('');
    setError('');
    try {
      const updated = await creatorRequest<CreatorDashboard>(api, action);
      setData(updated);
      setNotice(action.action === 'requestRecheck' && data ? bonusNotice(data, updated, action.claimId) : success);
      return true;
    } catch (e) {
      onError(e);
      return false;
    } finally {
      actionInFlight.current = false;
      setActionName(null);
    }
  }
  async function sendPost(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (
      await act(
        {
          action: 'submit',
          postUrl: postUrl.trim(),
          ...(proofNote.trim() ? { proofNote: proofNote.trim() } : {}),
          ...(originalClaimId ? { originalClaimId } : {}),
        },
        'Lien enregistré. Le suivi est disponible dans tes publications.',
      )
    ) {
      setPostUrl('');
      setProofNote('');
      setOriginalClaimId('');
    }
  }
  const originals =
    data?.claims.filter(
      (claim) => !claim.originalClaimId && (claim.status === 'submitted' || claim.status === 'approved'),
    ) ?? [];
  const memberPolicy = data?.member?.policy ?? CREATOR_REWARD_POLICY;
  const trimmedUrl = postUrl.trim();
  const network =
    parseCreatorPostUrl(trimmedUrl)?.platform ?? (trimmedUrl && tikTokShareUrl(trimmedUrl) ? 'tiktok' : null);
  const account = data && (
    <CreatorAccount
      member={data.member}
      origin={origin}
      busy={busy}
      onJoin={() => void act({ action: 'join' }, 'Candidature enregistrée. Ton lien personnel est prêt.')}
      onRevocation={(message) => {
        setNotice(message);
        setData(null);
        setVersion((v) => v + 1);
      }}
    />
  );
  const wallet = data && <WalletLots lots={data.lots} />;

  if (guest) return <CreatorAccess submit={submit} />;
  return (
    <div className={ui.desk}>
      <header className={ui.pageHead}>
        <div>
          <h1>{submit ? 'Relier un post' : 'Mon espace créateur'}</h1>
          <p>
            {submit
              ? 'Un lien suffit pour lancer la vérification.'
              : 'Tes publications et tes crédits MaxVideoAI.'}
          </p>
        </div>
        {data && (
          <div className={ui.headActions}>
            <button
              type="button"
              className={ui.quietButton}
              disabled={busy || refreshing}
              onClick={() => setVersion((v) => v + 1)}
            >
              <RefreshCw size={15} aria-hidden="true" className={refreshing ? ui.spin : undefined} />{' '}
              {refreshing ? 'Actualisation…' : 'Actualiser'}
            </button>
            {!submit && (
              <Link className={ui.primaryButton} href="?vue=relier">
                <Link2 size={16} aria-hidden="true" /> Relier un post
              </Link>
            )}
            {submit && data.claims.length > 0 && (
              <a className={ui.textLink} href="#mes-depots">
                Mes publications <ArrowDown size={14} aria-hidden="true" />
              </a>
            )}
          </div>
        )}
      </header>
      {error && (
        <div role="alert" className={ui.feedback} data-error="true">
          <CircleAlert size={18} aria-hidden="true" />
          <span>{error}</span>
          <button type="button" className={ui.textLink} onClick={() => setVersion((v) => v + 1)}>
            Réessayer
          </button>
        </div>
      )}
      {notice && (
        <div role="status" className={ui.feedback}>
          <CheckCircle2 size={18} aria-hidden="true" />
          <span>{notice}</span>
          {data && data.claims.length > 0 && submit && (
            <a href="#mes-depots" className={ui.textLink}>
              Voir le suivi <ArrowDown size={14} aria-hidden="true" />
            </a>
          )}
        </div>
      )}
      {!data ? (
        !error && (
          <div role="status" className={ui.loading}>
            <LoaderCircle size={20} className={ui.spin} aria-hidden="true" />
            Chargement de ton espace…
          </div>
        )
      ) : (
        <>
          <div className={submit ? ui.depositGrid : ui.summaryGrid}>
            {submit ? (
              <>
                <form onSubmit={sendPost} className={ui.formPanel}>
                  <div className={ui.formHeading}>
                    <span className={ui.formMark}>
                      <Link2 size={25} aria-hidden="true" />
                    </span>
                    <h2>Ta publication</h2>
                  </div>
                  <label className={ui.field} htmlFor="creator-post-url">
                    Lien du post
                  </label>
                  <div className={ui.urlBox}>
                    <Link2 aria-hidden="true" size={18} />
                    <input
                      id="creator-post-url"
                      type="url"
                      required
                      maxLength={2048}
                      value={postUrl}
                      aria-describedby="creator-network-hint"
                      inputMode="url"
                      autoCapitalize="none"
                      spellCheck={false}
                      onChange={(event) => setPostUrl(event.target.value)}
                      placeholder="Colle le lien de ta publication"
                    />
                  </div>
                  <div className={ui.networks} id="creator-network-hint" aria-live="polite">
                    {network ? (
                      <>
                        <Video aria-hidden="true" size={14} />
                        <strong>{platformNames[network]}</strong> ·{' '}
                        {memberPolicy.eligiblePlatforms.includes(network)
                          ? 'Réseau éligible au pilote'
                          : 'Soumission pour la galerie'}
                      </>
                    ) : trimmedUrl ? (
                      'Colle le lien direct d’une publication YouTube, Instagram, TikTok ou X.'
                    ) : (
                      <>
                        YouTube <i /> Instagram <i /> TikTok <i /> X
                      </>
                    )}
                  </div>
                  <details className={ui.optional}>
                    <summary>
                      <span>Ajouter des détails facultatifs</span>
                      <ChevronDown size={16} aria-hidden="true" />
                    </summary>
                    <div className={ui.extraFields}>
                      {originals.length > 0 && (
                        <label>
                          Création déjà déposée
                          <select
                            value={originalClaimId}
                            onChange={(event) => setOriginalClaimId(event.target.value)}
                          >
                            <option value="">Laisser l’équipe identifier la création</option>
                            {originals.map((claim) => (
                              <option key={claim.id} value={claim.id}>
                                Même création que {claim.postUrl}
                              </option>
                            ))}
                          </select>
                        </label>
                      )}
                      <label>
                        Note pour l’équipe
                        <textarea
                          maxLength={1500}
                          value={proofNote}
                          onChange={(event) => setProofNote(event.target.value)}
                          placeholder="Par exemple, la mention MaxVideoAI apparaît à 0:12."
                        />
                      </label>
                    </div>
                  </details>
                  <button type="submit" className={ui.amberButton} disabled={busy}>
                    {actionName === 'submit' ? (
                      <LoaderCircle size={16} className={ui.spin} aria-hidden="true" />
                    ) : (
                      <Send size={16} aria-hidden="true" />
                    )}
                    {actionName === 'submit' ? 'Envoi en cours…' : 'Envoyer le lien'}
                  </button>
                  <div className={ui.formHelp}>
                    <LockKeyhole size={15} aria-hidden="true" />
                    <p>
                      Ta note reste privée. Une publication validée peut apparaître en galerie avec son auteur
                      et le relevé de vues publiques.
                    </p>
                  </div>
                  <div className={ui.formHelp}>
                    <CornerDownLeft size={15} aria-hidden="true" />
                    <p>Chaîne YouTube connectée ? Tu peux aussi déposer ta vidéo avant sa mise en public.</p>
                  </div>
                </form>
                <div className={ui.side}>
                  {account}
                  {wallet}
                </div>
              </>
            ) : (
              <>
                {wallet}
                {account}
              </>
            )}
          </div>
          <PostHistory
            policy={memberPolicy}
            remainingAllowanceCents={data.member?.admittedAt ? memberPolicy.lifetimeCents - data.member.issuedCents : 0}
            claims={data.claims}
            lots={data.lots}
            busy={busy}
            onAction={act}
            submit={submit}
          />
        </>
      )}
    </div>
  );
}
