import Link from 'next/link';
import {
  Check,
  CheckCheck,
  CircleDashed,
  Copy,
  ExternalLink,
  Link2,
  MousePointer2,
  Plus,
  Radio,
} from 'lucide-react';
import { useState } from 'react';
import { CREATOR_REWARD_POLICY, type CreatorMember } from '@/lib/creator-rewards-contract';
import { formatDate, platformNames } from '../_lib/gallery';
import { CreatorYouTubeConnection } from './CreatorYouTubeConnection.client';
import ui from './espace.module.css';

const currency = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'USD' });

export function CreatorAccount({
  member,
  origin,
  busy,
  onJoin,
  onRevocation,
}: {
  member: CreatorMember | null;
  origin: string;
  busy: boolean;
  onJoin: () => void;
  onRevocation: (message: string) => void;
}) {
  const [copiedLink, setCopiedLink] = useState('');
  const [copyError, setCopyError] = useState(false);
  const policy = member?.policy ?? CREATOR_REWARD_POLICY;
  const link = member ? origin + member.trackingPath : '';
  const monthly = member?.monthlyUsage;
  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopiedLink(link);
      setCopyError(false);
    } catch {
      setCopyError(true);
    }
  }

  return (
    <section className={ui.panel}>
      <div className={ui.sectionHead}>
        <span className={ui.icon}>
          <Link2 size={19} aria-hidden="true" />
        </span>
        <h2>{member ? 'Mon lien personnel' : 'Rejoindre le pilote'}</h2>
      </div>
      {member ? (
        <>
          <p className={ui.support}>Ajoute ce lien à ta publication pour suivre les clics.</p>
          <div className={ui.shareField}>
            <input
              id="creator-share-link"
              aria-label="Lien à partager"
              readOnly
              value={link}
              onFocus={(event) => event.currentTarget.select()}
            />
            <button type="button" className={ui.copyButton} onClick={copy} disabled={!origin}>
              {copiedLink === link ? (
                <Check size={15} aria-hidden="true" />
              ) : (
                <Copy size={15} aria-hidden="true" />
              )}
              <span aria-live="polite">{copiedLink === link ? 'Lien copié' : 'Copier le lien'}</span>
            </button>
          </div>
          {copyError && (
            <p role="status" className={ui.support}>
              Sélectionne le lien et copie-le avec ton clavier.
            </p>
          )}
          <div className={ui.accountStats}>
            <span>
              <MousePointer2 size={14} aria-hidden="true" />
              <strong>{member.clicks.toLocaleString('fr-FR')}</strong>
              {member.clicks > 1 ? 'clics enregistrés' : 'clic enregistré'}
            </span>
            <span className={ui.memberState} data-admitted={Boolean(member.admittedAt)}>
              {member.admittedAt ? (
                <CheckCheck size={14} aria-hidden="true" />
              ) : (
                <CircleDashed size={14} aria-hidden="true" />
              )}
              {member.admittedAt ? 'Pilote actif' : 'Candidature en cours'}
            </span>
          </div>
          {monthly && (
            <div className={ui.quota}>
              <div>
                <strong>Publications récompensées ce mois-ci</strong>
                <span>
                  {monthly.used} sur {monthly.limit}
                </span>
              </div>
              {monthly.limit > 0 && (
                <progress
                  aria-label="Publications récompensées ce mois-ci"
                  max={monthly.limit}
                  value={Math.min(monthly.limit, monthly.used)}
                />
              )}
              <p>
                {monthly.used >= monthly.limit
                  ? 'Quota atteint. Tu peux toujours déposer un lien.'
                  : 'Les originaux et leurs republications partagent ce quota.'}{' '}
                Renouvellement le <time dateTime={monthly.resetsAt}>{formatDate(monthly.resetsAt)}</time>{' '}
                (UTC).
              </p>
            </div>
          )}
          <details className={ui.disclosure}>
            <summary>
              <span>
                <Radio size={15} aria-hidden="true" /> Participation au pilote
              </span>
              <Plus size={16} aria-hidden="true" />
            </summary>
            {member.admittedAt ? (
              <p>
                Admis le {formatDate(member.admittedAt)}. Il reste{' '}
                {currency.format(Math.max(0, policy.lifetimeCents - member.issuedCents) / 100)} sur ton
                plafond de {currency.format(policy.lifetimeCents / 100)}.
              </p>
            ) : (
              <p>L’équipe étudie ta candidature. Tu peux déjà proposer une publication pour la galerie.</p>
            )}
            {member.verifiedHandles.length > 0 && (
              <ul className={ui.handles} aria-label="Comptes vérifiés">
                {member.verifiedHandles.map((value) => {
                  const [network, handle] = value.split(':');
                  return (
                    <li key={value}>
                      {platformNames[network]} · @{handle}
                    </li>
                  );
                })}
              </ul>
            )}
            <Link href="/fr/createurs?conditions=1#conditions-du-pilote" className={ui.textLink}>
              Conditions du pilote <ExternalLink size={13} aria-hidden="true" />
            </Link>
          </details>
        </>
      ) : (
        <div className={ui.invitation}>
          {policy.welcomeCents > 0 && (
            <div className={ui.welcome}>
              <span>Crédits de bienvenue</span>
              <strong>{currency.format(policy.welcomeCents / 100)}</strong>
            </div>
          )}
          <p>
            Demande ton lien personnel. L’équipe examine ta candidature au pilote de {policy.admissions}{' '}
            places{policy.welcomeCents > 0 ? ' et crédite ton compte à l’admission' : ''}.
          </p>
          <div className={ui.actions}>
            <button type="button" className={ui.primaryButton} disabled={busy} onClick={onJoin}>
              Demander une place <Plus size={16} aria-hidden="true" />
            </button>
            <Link href="/fr/createurs?conditions=1#conditions-du-pilote" className={ui.textLink}>
              Conditions du pilote
            </Link>
          </div>
        </div>
      )}
      <CreatorYouTubeConnection onRevocation={onRevocation} />
    </section>
  );
}
