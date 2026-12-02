'use client';

import { useCreatorControlsReady } from '../_lib/use-creator-controls-ready';
import Link from 'next/link';
import { useState } from 'react';
import { Aperture, ArrowUpRight, CirclePlay, Clapperboard, LayoutDashboard, Link2, PanelLeftClose, PanelLeftOpen, Ticket } from 'lucide-react';
import { CREATOR_CREDIT_MODELS } from '@/lib/creator-credit-engines';
import styles from '../creators.module.css';

const links = [
  { view: 'programme', href: '/fr/createurs', label: 'Le programme', icon: Ticket },
  { view: 'galerie', href: '/fr/createurs?vue=galerie', label: 'Galerie', icon: Clapperboard },
  { view: 'credits', href: '/fr/createurs?vue=credits', label: 'Mon espace', icon: LayoutDashboard },
  { view: 'relier', href: '/fr/createurs?vue=relier', label: 'Relier un post', icon: Link2 },
] as const;

export function CreatorNavigation({ view }: { view: typeof links[number]['view'] }) {
  const ready = useCreatorControlsReady();
  const [compact, setCompact] = useState(false);
  return (
    <nav aria-label="Rubrique créateurs" className={styles.sectionNav} data-compact={compact}>
      <a className={styles.skipNav} href="#creator-content">Aller au contenu créateurs</a>
      <div className={styles.spaceName}>
        <span className={styles.spaceMark}><Aperture aria-hidden="true" size={20} strokeWidth={1.6} /></span>
        <span className={styles.wordmark}>Créateurs</span>
      </div>
      <div className={styles.tabs}>
        {links.map(({ view: destination, href, label, icon: Icon }) => (
          <Link className={styles.navLink} key={destination} href={href} prefetch={false}
            aria-label={label} title={label} aria-current={view === destination ? 'page' : undefined}>
            <Icon aria-hidden="true" size={18} strokeWidth={1.7} /><span>{label}</span>
          </Link>
        ))}
      </div>
      <div className={styles.railTools}>
        {CREATOR_CREDIT_MODELS.length > 0 && (
          <Link className={styles.generateLink} href="/app?creator=1" prefetch={false}
            aria-label="Ouvrir le générateur en mode créateur" title="Générer en mode créateur">
            <CirclePlay size={17} aria-hidden="true" /><span>Mode créateur</span><ArrowUpRight size={13} aria-hidden="true" />
          </Link>
        )}
        <button type="button" className={styles.collapse} disabled={!ready} aria-expanded={!compact}
          aria-label={compact ? 'Déployer le menu créateurs' : 'Réduire le menu créateurs'}
          title={compact ? 'Déployer le menu créateurs' : 'Réduire le menu créateurs'} onClick={() => setCompact(value => !value)}>
          {compact ? <PanelLeftOpen size={16} aria-hidden="true" /> : <PanelLeftClose size={16} aria-hidden="true" />}
          <span>Réduire le menu</span>
        </button>
      </div>
    </nav>
  );
}
