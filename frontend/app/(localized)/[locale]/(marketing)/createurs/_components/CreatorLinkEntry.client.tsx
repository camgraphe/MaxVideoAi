'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, Link2 } from 'lucide-react';
import { useEffect, useId, useState, type FormEvent } from 'react';
import { buildLoginHref } from '@/lib/auth-entry-href';
import { creatorLink, readCreatorDraft, saveCreatorDraft } from '../_lib/creator-draft';
import { platformNames } from '../_lib/gallery';
import { useCreatorControlsReady } from '../_lib/use-creator-controls-ready';
import s from './link-entry.module.css';

const depositPath = '/fr/createurs?vue=relier';

export function CreatorLinkEntry({
  eligiblePlatforms,
  signIn = false,
}: {
  eligiblePlatforms: readonly string[];
  signIn?: boolean;
}) {
  const router = useRouter();
  const ready = useCreatorControlsReady();
  const id = useId();
  const [url, setUrl] = useState('');
  const [attempted, setAttempted] = useState(false);
  const [storageError, setStorageError] = useState(false);
  const link = creatorLink(url);
  const signInHref = buildLoginHref({ mode: 'signin', nextPath: depositPath, locale: 'fr' });
  const signUpHref = buildLoginHref({ mode: 'signup', nextPath: depositPath, locale: 'fr' });

  useEffect(() => setUrl(readCreatorDraft()), []);

  function continueWithLink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAttempted(true);
    if (!link) return;
    if (!saveCreatorDraft(link.url)) {
      setStorageError(true);
      return;
    }
    router.push(signIn ? signInHref : depositPath);
  }

  return (
    <form className={s.entry} onSubmit={continueWithLink} noValidate>
      <label htmlFor={id}>Lien de ta publication</label>
      <div className={s.control}>
        <Link2 size={21} aria-hidden="true" />
        <input
          id={id}
          disabled={!ready}
          type="url"
          inputMode="url"
          maxLength={2048}
          autoCapitalize="none"
          spellCheck={false}
          placeholder="Colle ton lien ici"
          value={url}
          aria-required="true"
          aria-invalid={attempted && !link ? true : undefined}
          aria-describedby={id + '-hint'}
          onChange={(event) => {
            setUrl(event.target.value);
            setStorageError(false);
          }}
        />
        <button type="submit" disabled={!ready}>{signIn ? 'Se connecter' : 'Continuer'}<ArrowRight size={17} aria-hidden="true" /></button>
      </div>
      <p className={s.hint} id={id + '-hint'} aria-live="polite">
        {storageError
          ? 'Ton navigateur bloque le brouillon. Tu pourras coller ton lien après connexion.'
          : link
            ? <><strong>{platformNames[link.platform]} détecté</strong>{eligiblePlatforms.includes(link.platform) ? '' : ' · Dépôt pour la galerie'}</>
            : attempted
              ? 'Colle le lien direct d’une publication YouTube, Instagram, TikTok ou X.'
              : 'YouTube, Instagram, TikTok et X'}
      </p>
      {signIn && (
        <div className={s.accountLinks}>
          <Link href={signUpHref} onClick={() => saveCreatorDraft(url)}>Créer un compte</Link>
          <Link href={signInHref} onClick={() => saveCreatorDraft(url)}>Me connecter sans lien</Link>
        </div>
      )}
      {!signIn && storageError && <Link className={s.fallback} href={depositPath}>Ouvrir le dépôt</Link>}
    </form>
  );
}
