'use client';

import Link from 'next/link';
import {
  ArrowRight,
  Check,
  ChevronDown,
  Copy,
  Link2,
  LockKeyhole,
  MousePointer2,
  RefreshCw,
  UserRound,
} from 'lucide-react';
import { useState, useCallback, useEffect, useRef, type FormEvent } from 'react';
import { buildLoginHref } from '@/lib/auth-entry-href';
import {
  CREATOR_REWARD_POLICY as policy,
  type CreatorAction,
  type CreatorDashboard,
} from '@/lib/creator-rewards-contract';
import { creatorRequest, CreatorRequestError } from '@/lib/creator-rewards-client';
import { PostHistory, WalletLots } from './CreatorHistory';
import { CreatorYouTubeConnection } from './CreatorYouTubeConnection.client';
import styles from '../creators.module.css';
import space from './espace.module.css';
import { formatDate, platformNames } from '../_lib/gallery';

const api = '/api/creator-rewards';
export function CreatorSpace({ submit }: { submit: boolean }) {
  const [data, setData] = useState<CreatorDashboard | null>(null);
  const [guest, setGuest] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [postUrl, setPostUrl] = useState('');
  const [originalClaimId, setOriginalClaimId] = useState('');
  const [proofNote, setProofNote] = useState('');
  const [copied, setCopied] = useState(false);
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
    setBusy(true);
    setNotice('');
    setError('');
    try {
      setData(await creatorRequest<CreatorDashboard>(api, action));
      setNotice(success);
      return true;
    } catch (e) {
      onError(e);
      return false;
    } finally {
      actionInFlight.current = false;
      setBusy(false);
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
        'Post reçu. Tu peux suivre la vérification dans ton espace.',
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
  const memberPolicy = data?.member?.policy ?? policy;
  const capacity = data?.member ? Math.max(0, memberPolicy.lifetimeCents - data.member.issuedCents) / 100 : 0;
  const link = data?.member ? origin + data.member.trackingPath : '';
  const nextPath = `/fr/createurs?vue=${submit ? 'relier' : 'credits'}`;
  const pilot = data?.member;
  const account = data && (
    <section className={`${styles.panel} ${space.account}`}>
      <div className={space.sectionTitle}>
        <span className={space.icon}>
          <Link2 size={20} aria-hidden="true" />
        </span>
        <h2>{pilot ? 'Mon lien personnel' : 'Rejoindre le pilote'}</h2>
      </div>
      {pilot ? (
        <>
          <p>Ajoute ce lien à ta publication pour retrouver ici les visites qu’elle génère.</p>
          <div className={space.shareField}>
            <input
              id="creator-share-link"
              aria-label="Lien à partager"
              readOnly
              value={link}
              onFocus={(event) => event.currentTarget.select()}
            />
            <button
              type="button"
              className={space.copyButton}
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(link);
                  setCopied(true);
                } catch {
                  setNotice('Sélectionne le lien dans le champ et copie-le.');
                }
              }}
            >
              {copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
              {copied ? 'Lien copié' : 'Copier le lien'}
            </button>
          </div>
          <span className={space.clicks}>
            <MousePointer2 size={15} aria-hidden="true" />
            {pilot.clicks.toLocaleString('fr-FR')}{' '}
            {pilot.clicks > 1 ? 'clics enregistrés' : 'clic enregistré'}
          </span>
          <div className={space.accountFoot}>
            {pilot.admittedAt ? (
              <>
                <strong>Pilote rejoint le {formatDate(pilot.admittedAt)}</strong>
                <p>
                  Tu peux encore obtenir{' '}
                  {capacity.toLocaleString('fr-FR', { style: 'currency', currency: 'USD' })} sur le plafond de{' '}
                  {(memberPolicy.lifetimeCents / 100).toLocaleString('fr-FR', {
                    style: 'currency',
                    currency: 'USD',
                  })}
                  .
                </p>
              </>
            ) : (
              <>
                <strong>Candidature en cours</strong>
                <p>Tu peux déjà déposer un post pour la galerie pendant que l’équipe étudie ta demande.</p>
              </>
            )}
            {pilot.verifiedHandles.length > 0 && (
              <ul className={space.handles} aria-label="Comptes vérifiés">
                {pilot.verifiedHandles.map((value) => {
                  const [network, handle] = value.split(':');
                  return (
                    <li key={value}>
                      {platformNames[network]} · @{handle}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </>
      ) : (
        <>
          <p>
            Demande une des {policy.admissions} places et récupère ton lien personnel. L’équipe vérifie ta
            candidature avant d’attribuer les crédits de bienvenue.
          </p>
          <button
            type="button"
            className={styles.button}
            disabled={busy}
            onClick={() => void act({ action: 'join' }, 'Candidature enregistrée.')}
          >
            Demander une place <ArrowRight size={16} aria-hidden="true" />
          </button>
        </>
      )}
      {pilot?.monthlyUsage && (
        <div className={space.accountFoot}>
          <strong>Publications récompensées ce mois-ci</strong>
          <p>
            {pilot.monthlyUsage.used} sur {pilot.monthlyUsage.limit} · Renouvellement le{' '}
            {formatDate(pilot.monthlyUsage.resetsAt)} (UTC).
          </p>
          <p>
            Les originaux et leurs republications partagent ce quota. Tu peux toujours déposer un lien ou
            demander un nouveau relevé.
          </p>
        </div>
      )}
      <CreatorYouTubeConnection
        onRevocation={(message) => {
          setNotice(message);
          setData(null);
          setVersion((v) => v + 1);
        }}
      />
      <Link className={space.textLink} href="?vue=programme">
        Lire les conditions du pilote <ArrowRight size={14} aria-hidden="true" />
      </Link>
    </section>
  );
  const wallet = data && <WalletLots lots={data.lots} />;
  return (
    <>
      <header className={space.head}>
        <div>
          <h1 className={styles.pageTitle}>
            {submit ? (
              <>
                Relier <em>un post.</em>
              </>
            ) : (
              <>
                Mon espace <em>créateur.</em>
              </>
            )}
          </h1>
          <p className={styles.lead}>
            {submit
              ? 'Colle le lien de ta publication. MaxVideoAI se charge de la vérification.'
              : 'Retrouve ton lien personnel, tes publications et les échéances de tes crédits.'}
          </p>
        </div>
        <div className={space.headActions}>
          {data && (
            <button
              className={styles.secondary}
              type="button"
              disabled={busy || refreshing}
              onClick={() => setVersion((v) => v + 1)}
            >
              <RefreshCw size={15} aria-hidden="true" />
              {refreshing ? 'Actualisation…' : 'Actualiser'}
            </button>
          )}
          {data && !submit && (
            <Link className={styles.cta} href="?vue=relier">
              Relier un post <ArrowRight size={16} aria-hidden="true" />
            </Link>
          )}
          {submit && data && data.claims.length > 0 && (
            <a className={space.textLink} href="#mes-depots">
              Voir mes dépôts <ArrowRight size={14} aria-hidden="true" />
            </a>
          )}
        </div>
      </header>
      {error && (
        <div role="alert" className={styles.notice}>
          {error}{' '}
          <button type="button" className={styles.inlineLink} onClick={() => setVersion((v) => v + 1)}>
            Réessayer
          </button>
        </div>
      )}
      {notice && (
        <p role="status" className={styles.notice}>
          {notice}
        </p>
      )}
      {guest ? (
        <div className={space.guest}>
          <section className={`${styles.panel} ${space.guestMain}`}>
            <span className={space.icon}>
              <UserRound size={23} aria-hidden="true" />
            </span>
            <h2>Continue avec ton compte MaxVideoAI</h2>
            <p>
              {submit
                ? 'Connecte-toi pour déposer le lien du post. Tu retrouveras ici la décision de l’équipe.'
                : 'Ton compte regroupe tes publications, ton lien personnel et les crédits que tu obtiens.'}
            </p>
            <div className={styles.actions}>
              <Link className={styles.cta} href={buildLoginHref({ mode: 'signin', nextPath, locale: 'fr' })}>
                Se connecter <ArrowRight size={16} aria-hidden="true" />
              </Link>
              <Link
                className={space.textLink}
                href={buildLoginHref({ mode: 'signup', nextPath, locale: 'fr' })}
              >
                Créer un compte
              </Link>
            </div>
          </section>
          <aside className={space.guestAside}>
            <h2>{submit ? 'Avant de déposer' : 'Le programme pilote'}</h2>
            <p>
              {submit
                ? 'Copie le lien de ta publication sur YouTube, TikTok, Instagram ou X. Tu peux le déposer sans connecter ton compte social.'
                : `Le pilote accueille jusqu’à ${policy.admissions} créateurs. L’équipe examine chaque candidature avant d’ouvrir les crédits de bienvenue.`}
            </p>
            <Link href="?vue=programme" className={space.textLink}>
              Lire les conditions du pilote <ArrowRight size={14} aria-hidden="true" />
            </Link>
          </aside>
        </div>
      ) : !data ? (
        !error && (
          <p className={styles.notice} role="status">
            Chargement de ton espace…
          </p>
        )
      ) : (
        <div className={space.layout}>
          {submit ? (
            <div className={space.depositGrid}>
              <form onSubmit={sendPost} className={`${styles.panel} ${space.formPanel}`}>
                <h2>Ta publication</h2>
                <div className={styles.stack}>
                  <label className={styles.field}>
                    Lien du post
                    <input
                      type="url"
                      required
                      maxLength={2048}
                      value={postUrl}
                      onChange={(event) => setPostUrl(event.target.value)}
                      placeholder="https://…"
                    />
                    <small>
                      TikTok, YouTube, Instagram ou X. Une vidéo YouTube de ta chaîne connectée peut aussi
                      être déposée avant sa mise en ligne.
                    </small>
                  </label>
                  <details className={space.optional}>
                    <summary>
                      Ajouter des détails facultatifs <ChevronDown size={16} aria-hidden="true" />
                    </summary>
                    <div className={styles.stack}>
                      {originals.length > 0 && (
                        <label className={styles.field}>
                          Création déjà déposée
                          <select
                            value={originalClaimId}
                            onChange={(event) => setOriginalClaimId(event.target.value)}
                          >
                            <option value="">Laisser MaxVideoAI vérifier le rattachement</option>
                            {originals.map((c) => (
                              <option key={c.id} value={c.id}>
                                Même création que {c.postUrl}
                              </option>
                            ))}
                          </select>
                        </label>
                      )}
                      <label className={styles.field}>
                        Note pour l’équipe
                        <textarea
                          maxLength={1500}
                          value={proofNote}
                          onChange={(event) => setProofNote(event.target.value)}
                          placeholder="Par exemple, MaxVideoAI apparaît à 0:12."
                        />
                      </label>
                    </div>
                  </details>
                </div>
                <p className={space.privacy}>
                  <LockKeyhole size={16} aria-hidden="true" />
                  <span>
                    La galerie affiche uniquement les posts validés, le compte auteur et le relevé public
                    daté. Ta note reste privée.
                  </span>
                </p>
                <div className={styles.actions}>
                  <button type="submit" className={styles.button} disabled={busy}>
                    Envoyer à l’équipe
                  </button>
                </div>
              </form>
              <aside className={space.aside}>
                {account}
                {wallet}
              </aside>
            </div>
          ) : (
            <div className={space.summaryGrid}>
              {wallet}
              {account}
            </div>
          )}
          <PostHistory
            policy={memberPolicy}
            claims={data.claims}
            lots={data.lots}
            busy={busy}
            onAction={act}
          />
        </div>
      )}
    </>
  );
}
