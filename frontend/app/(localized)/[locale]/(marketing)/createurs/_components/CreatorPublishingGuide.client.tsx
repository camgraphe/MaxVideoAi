'use client';

import { useCreatorControlsReady } from '../_lib/use-creator-controls-ready';
import Link from 'next/link';
import { useState } from 'react';
import { ArrowRight, Link2, CircleCheck } from 'lucide-react';
import s from './program.module.css';

export function CreatorPublishingGuide({ networks, youtubeTracking, localPreview }: {
  networks: { key: string; label: string }[];
  youtubeTracking: boolean;
  localPreview: boolean;
}) {
  const ready = useCreatorControlsReady();
  const [selected, select] = useState(networks.find(item => item.key === 'youtube') ?? networks[0]);
  return (
    <section className={s.guide} aria-labelledby="titre-participer">
      <div className={s.panelTitle}><Link2 size={20} aria-hidden="true" /><h2 id="titre-participer">Préparer ma publication</h2></div>
      {selected ? (
        <>
          <fieldset className={s.platforms} disabled={!ready}>
            <legend className="sr-only">Réseau de publication</legend>
            {networks.map(network => (
              <label className={s.platform} key={network.key}>
                <input type="radio" name="creator-program-network" value={network.key}
                  checked={selected?.key === network.key} onChange={() => select(network)} />
                <span>{network.label}</span>
              </label>
            ))}
          </fieldset>
          <div key={selected.key} className={s.guideBody}>
            <h3>Avant de publier sur {selected.label}</h3>
            <p>Mentionne MaxVideoAI et les crédits reçus. Ajoute ton lien personnel et active la déclaration commerciale du réseau.</p>
            <p>{selected.key === 'youtube'
              ? 'Pour un Short, indique où trouver le lien sur ton profil de chaîne.'
              : 'Si ton lien est dans ta bio, indique-le dans la publication.'}</p>
            <div className={s.checkNote}>
              <CircleCheck size={17} aria-hidden="true" />
              <p>{selected.key === 'youtube' && youtubeTracking
                ? 'Une fois ta chaîne connectée, MaxVideoAI peut suivre les vues de ta vidéo après sa validation.'
                : 'Après le dépôt du lien, notre équipe vérifie le post et les vues organiques.'}</p>
            </div>
          </div>
          <Link className={s.textAction} href="?vue=relier">Relier un post <ArrowRight size={17} aria-hidden="true" /></Link>
        </>
      ) : <p>Aucun réseau ouvert aux récompenses de publication pour le moment.</p>}
      {localPreview && (
        <div><Link className={s.textAction} href="?vue=preparer">Tester la programmation YouTube <ArrowRight size={17} aria-hidden="true" /></Link></div>
      )}
    </section>
  );
}
