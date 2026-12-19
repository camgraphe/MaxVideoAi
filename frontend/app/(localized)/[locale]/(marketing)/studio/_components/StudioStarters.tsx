import NextLink from 'next/link';
import { ArrowUpRight, ChevronDown } from 'lucide-react';
import { MiloIdeaArtwork } from '@/components/milo/MiloIdeaArtwork';
import { studioStarters, studioStarterId, type StudioStarterCard } from '@/lib/studio/studio-starters';
import { ideaCopy, type IdeaLocale } from '@/lib/studio/conversation-ideas';
import css from './studio-starters.module.css';

type Props = { entryHref: string; locale: IdeaLocale };

export function StudioStarters({ entryHref, locale }: Props) {
  const t = ideaCopy(locale);
  const ideas = studioStarters(locale);

  function grid(group: readonly StudioStarterCard[]) {
    return <div className={css.grid}>
      {group.map(({id, title}) => (
        <NextLink
          key={id}
          href={`${entryHref}&starter=${studioStarterId(id)}`}
          prefetch={false}
          className={css.card}
          data-studio-idea={id}
          data-analytics-event="cta_click"
          data-analytics-cta-name={`studio_idea_${id}`}
          data-analytics-cta-location="studio_ideas"
          data-analytics-target-family="studio"
          aria-describedby="studio-ideas-note"
        >
          <MiloIdeaArtwork id={id} className={css.thumb}/>
          <span>{title}</span>
          <ArrowUpRight size={19} strokeWidth={1.65} aria-hidden />
        </NextLink>
      ))}
    </div>;
  }

  return <section id="ideas" className={css.ideas} aria-labelledby="studio-ideas-title">
    <h2 id="studio-ideas-title">{t('What would you like to make?', 'Que voulez-vous créer ?', '¿Qué quieres crear?')}</h2>
    <p id="studio-ideas-note">{t(
      'Pick an idea to open it in Studio. You can edit the prompt before you send it.',
      'Choisissez une idée pour l’ouvrir dans Studio. Vous pouvez modifier le prompt avant de l’envoyer.',
      'Elige una idea para abrirla en Studio. Puedes editar el prompt antes de enviarlo.',
    )}</p>
    {grid(ideas.slice(0, 6))}
    <details>
      <summary>
        <span>{t('More ideas', 'Plus d’idées', 'Más ideas')}</span>
        <span>{t('Fewer ideas', 'Moins d’idées', 'Menos ideas')}</span>
        <ChevronDown size={16} aria-hidden />
      </summary>
      {grid(ideas.slice(6))}
    </details>
  </section>;
}
