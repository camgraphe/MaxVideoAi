import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { buildLoginHref } from '@/lib/auth-entry-href';
import { CREATOR_REWARD_POLICY } from '@/lib/creator-rewards-contract';
import { CreatorLinkEntry } from './CreatorLinkEntry.client';
import ui from './espace.module.css';

export function CreatorAccess({ submit }: { submit: boolean }) {
  const nextPath = '/fr/createurs?vue=credits';
  return (
    <section className={ui.access}>
      <h1>{submit ? 'Relie ta publication' : 'Ton espace créateur'}</h1>
      <p>{submit
        ? 'Colle ton lien, puis connecte-toi pour l’envoyer. Tu retrouveras le résultat de la vérification ici.'
        : 'Connecte-toi pour retrouver tes publications, ton lien personnel et ton solde de crédits.'}</p>
      {submit ? (
        <CreatorLinkEntry eligiblePlatforms={CREATOR_REWARD_POLICY.eligiblePlatforms} signIn />
      ) : (
        <div className={ui.actions}>
          <Link className={ui.primaryButton} href={buildLoginHref({ mode: 'signin', nextPath, locale: 'fr' })}>
            Se connecter <ArrowRight size={16} aria-hidden="true" />
          </Link>
          <Link className={ui.quietButton} href={buildLoginHref({ mode: 'signup', nextPath, locale: 'fr' })}>
            Créer un compte
          </Link>
        </div>
      )}
    </section>
  );
}
