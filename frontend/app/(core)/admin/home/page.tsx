import Link from 'next/link';
import { ExternalLink } from 'lucide-react';
import { notFound } from 'next/navigation';
import { requireAdmin } from '@/server/admin';
import { exampleFilms, openingFilms } from './_lib/media';
import { HomeScreening } from './_components/HomeScreening.client';
import { ArchivedSlots } from './_components/ArchivedSlots';
import './home.css';

export const metadata = { title: 'Accueil du site' };
export const dynamic = 'force-dynamic';

const views = [['ouverture', 'Ouverture'], ['exemples', 'Exemples présentés'], ['archives', 'Anciens emplacements']] as const;

export default async function AdminHomepagePage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  try { await requireAdmin(); } catch { notFound(); }
  const requested = (await searchParams).view;
  const view = views.find(([id]) => id === requested)?.[0] ?? 'ouverture';
  const cinema = process.env.MAXVIDEOAI_HOME_HERO === 'v3';
  const examples = process.env.MAXVIDEOAI_HOME_SECTIONS === 'v3';
  const montage = cinema && view === 'ouverture';
  return <div className="ar-report ha-home">
    <header className="ad-heading">
      <div><h1>Accueil du site</h1>
        <p>Ouverture {cinema ? 'Cinéma' : 'classique'} · Sections {examples ? 'Cinéma' : 'classiques'}</p>
      </div>
      <a className="ad-button" href="/fr" target="_blank" rel="noopener noreferrer">Voir le site <ExternalLink size={14}/></a>
    </header>
    <nav className="ad-switch" aria-label="Contenu de l’accueil">
      {views.map(([id,label]) => <Link key={id} href={id === 'ouverture' ? '/admin/home' : '/admin/home?view='+id}
        aria-current={view === id ? 'page' : undefined} prefetch={false}>{label}</Link>)}
    </nav>
    {view === 'archives' ? <ArchivedSlots/> :
      <HomeScreening key={view} montage={montage} heading={montage ? 'Film d’ouverture' : view === 'exemples' ? 'Exemples de l’accueil' : 'Sélection d’ouverture'}
        films={view === 'exemples' ? await exampleFilms(examples) : openingFilms(cinema)}
        note={montage ? 'Le site lit un seul film monté. Chaque chapitre renvoie à la prise d’origine, dont la durée et le son peuvent différer du montage.'
          : view === 'exemples' && !examples ? 'Les exemples sont calculés à partir du catalogue et des sélections de modèles.'
          : 'La sélection est définie avec les médias du site. Sa modification nécessite une nouvelle publication du site.'}/>}
    <div className="ar-tools ha-links">
      <Link prefetch={false} href="/admin/playlists">Organiser les pages exemples</Link>
      <Link prefetch={false} href="/admin/marketing-media">Ouvrir la médiathèque</Link>
    </div>
  </div>;
}
