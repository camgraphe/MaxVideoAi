'use client';

import Link from 'next/link';
import { useState, useCallback, useEffect, type FormEvent } from 'react';
import { buildLoginHref } from '@/lib/auth-entry-href';
import {
  CREATOR_REWARD_POLICY as policy,
  type CreatorAction,
  type CreatorDashboard,
} from '@/lib/creator-rewards-contract';
import { creatorRequest, CreatorRequestError } from '@/lib/creator-rewards-client';
import { PostHistory, WalletLots } from './CreatorHistory';
import styles from '../creators.module.css';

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
  const onError = useCallback((e: unknown) => {
    if (e instanceof CreatorRequestError && e.status === 401) {
      setGuest(true);
      setData(null);
    } else {
      setError(e instanceof Error ? e.message : 'La demande a échoué. Réessaie dans un instant.');
    }
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    setOrigin(window.location.origin);
    setError('');
    setGuest(false);
    creatorRequest<CreatorDashboard>(api, undefined, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) setData(result);
      })
      .catch((e) => {
        if (!controller.signal.aborted) onError(e);
      });
    return () => controller.abort();
  }, [onError, version]);
  async function act(action: CreatorAction, success: string) {
    if (busy) return false;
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
          proofNote: proofNote.trim(),
          originalClaimId: originalClaimId || null,
        },
        'Post reçu. Tu peux suivre la vérification dans ton espace.',
      )
    ) {
      setPostUrl('');
      setProofNote('');
      setOriginalClaimId('');
    }
  }
  const memberPolicy = data?.member?.policy ?? policy;
  const capacity = data?.member ? Math.max(0, memberPolicy.lifetimeCents - data.member.issuedCents) / 100 : 0;
  const link = data?.member ? origin + data.member.trackingPath : '';
  const nextPath = `/fr/createurs?vue=${submit ? 'relier' : 'credits'}`;
  return (
    <>
      <header className={styles.pageHead}>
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
            ? 'Partage une publication de ton compte et indique le passage où tu parles de MaxVideoAI.'
            : 'Retrouve ton lien personnel, tes publications et les échéances de tes crédits.'}
        </p>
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
        <section className={styles.panel}>
          <h2>Continue avec ton compte MaxVideoAI</h2>
          <p>Ton compte relie tes publications, leurs décisions et les crédits que tu obtiens.</p>
          <div className={styles.actions}>
            <Link className={styles.cta} href={buildLoginHref({ mode: 'signin', nextPath, locale: 'fr' })}>
              Se connecter
            </Link>
            <Link
              className={styles.inlineLink}
              href={buildLoginHref({ mode: 'signup', nextPath, locale: 'fr' })}
            >
              Créer un compte
            </Link>
          </div>
        </section>
      ) : !data ? (
        !error && (
          <p className={styles.notice} role="status">
            Chargement de ton espace…
          </p>
        )
      ) : (
        <div className={styles.cols}>
          <div className={styles.stack}>
            {submit ? (
              <form onSubmit={sendPost} className={styles.panel}>
                <h2>Ta publication</h2>
                <div className={styles.stack}>
                  <label className={styles.field}>
                    Lien public du post
                    <input
                      type="url"
                      required
                      maxLength={2048}
                      value={postUrl}
                      onChange={(event) => setPostUrl(event.target.value)}
                      placeholder="https://…"
                    />
                    <small>
                      TikTok, YouTube, Instagram ou X. Copie l’adresse de la publication d’origine.
                    </small>
                  </label>
                  <label className={styles.field}>
                    Création
                    <select
                      value={originalClaimId}
                      onChange={(event) => setOriginalClaimId(event.target.value)}
                    >
                      <option value="">Nouvelle création originale</option>
                      {data.claims
                        .filter(
                          (c) => !c.originalClaimId && (c.status === 'submitted' || c.status === 'approved'),
                        )
                        .map((c) => (
                          <option key={c.id} value={c.id}>
                            Même création que {c.postUrl}
                          </option>
                        ))}
                    </select>
                    <small>
                      Si tu as déjà déposé cette création sur un autre réseau, sélectionne sa première
                      publication.
                    </small>
                  </label>
                  <label className={styles.field}>
                    Où apparaît MaxVideoAI ?
                    <textarea
                      required
                      maxLength={1500}
                      value={proofNote}
                      onChange={(event) => setProofNote(event.target.value)}
                      placeholder="À 0:12, je montre le résultat. Mon lien se trouve…"
                    />
                    <small>
                      Précise ton compte et le passage à regarder. Pour le pilote, indique la déclaration
                      commerciale et le relevé daté des vues organiques.
                    </small>
                  </label>
                </div>
                <p className={styles.caption}>
                  Après validation, le compte auteur, le lien et le compteur daté seront visibles dans la
                  galerie. Ces indications de vérification restent privées.
                </p>
                <div className={styles.actions}>
                  <button type="submit" className={styles.button} disabled={busy}>
                    Envoyer à l’équipe
                  </button>
                </div>
              </form>
            ) : null}
            <PostHistory
              policy={memberPolicy}
              claims={data.claims}
              lots={data.lots}
              busy={busy}
              onAction={act}
            />
          </div>
          <div className={styles.stack}>
            <section className={styles.panel}>
              <h2>{data.member ? 'Mon lien personnel' : 'Rejoindre le pilote'}</h2>
              {data.member ? (
                <>
                  <p>
                    {data.member.admittedAt
                      ? 'Tu as été admis au pilote. Tes publications sur les réseaux éligibles peuvent ouvrir droit aux crédits.'
                      : 'Ta candidature est enregistrée. Tu peux déjà déposer un post pour la galerie.'}
                  </p>
                  {data.member.admittedAt && (
                    <p>
                      Plafond encore disponible ·{' '}
                      {capacity.toLocaleString('fr-FR', { style: 'currency', currency: 'USD' })} sur{' '}
                      {(memberPolicy.lifetimeCents / 100).toLocaleString('fr-FR', {
                        style: 'currency',
                        currency: 'USD',
                      })}
                      .
                    </p>
                  )}
                  <label className={styles.field}>
                    Lien à partager{' '}
                    <input readOnly value={link} onFocus={(event) => event.currentTarget.select()} />
                  </label>
                  <div className={styles.actions}>
                    <button
                      type="button"
                      className={styles.secondary}
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(link);
                          setCopied(true);
                        } catch {
                          setNotice('Sélectionne le lien dans le champ et copie-le.');
                        }
                      }}
                    >
                      {copied ? 'Lien copié' : 'Copier le lien'}
                    </button>
                    <span>{data.member.clicks.toLocaleString('fr-FR')} clics enregistrés</span>
                  </div>
                </>
              ) : (
                <>
                  <p>
                    Obtiens ton lien personnel et demande une des {policy.admissions} places. L’équipe examine
                    ta candidature avant d’attribuer les crédits de bienvenue.
                  </p>
                  <div className={styles.actions}>
                    <button
                      type="button"
                      className={styles.button}
                      disabled={busy}
                      onClick={() => void act({ action: 'join' }, 'Candidature enregistrée.')}
                    >
                      Demander une place
                    </button>
                  </div>
                </>
              )}
              <Link className={styles.inlineLink} href="?vue=programme">
                Lire les conditions du pilote
              </Link>
            </section>
            <WalletLots lots={data.lots} />
          </div>
        </div>
      )}
    </>
  );
}
