import Link from 'next/link';
import { ArrowUpRight, ChevronRight } from 'lucide-react';

export const metadata = { title: 'Search Console' };

export default function AdminSeoPage() {
  return <div className="ar-report">
    <header className="ad-heading"><h1>Search Console</h1></header>
    <div className="divide-y divide-border border-y border-border">
      <a className="ar-line py-4" href="https://search.google.com/search-console" target="_blank" rel="noopener noreferrer">
        <span>Google Search Console<small className="ar-note block">Consulter les clics, les impressions et l’indexation d’une adresse.</small></span>
        <ArrowUpRight size={17}/>
      </a>
      <Link prefetch={false} className="ar-line py-4" href="/admin/video-seo">
        <span>SEO vidéo<small className="ar-note block">Vérifier l’éligibilité, corriger une fiche ou choisir une vignette.</small></span>
        <ChevronRight size={17}/>
      </Link>
      <a className="ar-line py-4" href="/sitemap-video.xml" target="_blank" rel="noopener noreferrer">
        <span>Sitemap vidéo<small className="ar-note block">Ouvrir le fichier XML actuellement servi par le site.</small></span>
        <ArrowUpRight size={17}/>
      </a>
    </div>
  </div>;
}
