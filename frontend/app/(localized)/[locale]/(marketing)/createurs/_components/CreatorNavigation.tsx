import Link from 'next/link';
import { ArrowUpRight, Aperture, Clapperboard, LayoutDashboard, Link2 } from 'lucide-react';
import styles from '../creators.module.css';

const links = [
  { view: 'programme', href: '/fr/createurs', label: 'Le programme', shortLabel: 'Programme', icon: Aperture },
  { view: 'galerie', href: '/fr/createurs?vue=galerie', label: 'Galerie', shortLabel: 'Galerie', icon: Clapperboard },
  { view: 'credits', href: '/fr/createurs?vue=credits', label: 'Mon espace', shortLabel: 'Mon espace', icon: LayoutDashboard },
] as const;

export function CreatorNavigation({ view }: { view: typeof links[number]['view'] | 'relier' }) {
  return (
    <nav aria-label="Rubrique créateurs" className={styles.sectionNav}>
      <a className={styles.skipNav} href="#creator-content">Aller au contenu créateurs</a>
      <div className={styles.tabs}>
        {links.map(({ view: destination, href, label, shortLabel, icon: Icon }) => (
          <Link className={styles.navLink} key={destination} href={href} prefetch={false}
            aria-label={label} aria-current={view === destination ? 'page' : undefined}>
            <Icon aria-hidden="true" size={17} strokeWidth={1.7} /><span>{shortLabel}</span>
          </Link>
        ))}
      </div>
      <Link className={styles.depositLink} href="/fr/createurs?vue=relier" prefetch={false}
        aria-label="Relier un post" aria-current={view === 'relier' ? 'page' : undefined}>
        <Link2 aria-hidden="true" size={16} /><span>Relier un post</span><ArrowUpRight aria-hidden="true" size={14} />
      </Link>
    </nav>
  );
}
