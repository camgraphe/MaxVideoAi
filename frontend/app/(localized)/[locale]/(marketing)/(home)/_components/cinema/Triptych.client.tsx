'use client';

import { useState } from 'react';
import Image from 'next/image';
import { ChevronDown, MessageCircle } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import demos from '@/config/home-cinema-demos.json';
import { ScenePlayer } from './ScenePlayer.client';
import { words, type Language } from './locale';

// Measure the join in the reviewed edit excerpt, not in the original generation.
const birthday = { join: demos.extend.joinFrame / demos.extend.fps, added: demos.extend.addedSeconds };

export function Triptych({ locale }: Language) {
  const t = words(locale);
  const [open, setOpen] = useState<number | null>(null);
  const chapters = [
    { mode: 'ref2v', title: t('Create', 'Créer', 'Crear'), tease: t('Direct the action', 'Dirigez la course', 'Dirige la acción'),
      media: demos.create,
      posterAlt: t('A woman starts to run past a conference table high above the city.',
        'Une femme s’élance le long d’une table de réunion en surplomb de la ville.',
        'Una mujer empieza a correr junto a una mesa de juntas en lo alto de un edificio.'),
      coverAlt: t('A woman flees an explosion in a conference room.',
        'Une femme fuit une explosion dans une salle de réunion.',
        'Una mujer escapa de una explosión en una sala de juntas.'),
      description: t('One character reference, a chase across a glass bridge and 16 seconds to get out.',
        'Un portrait de référence, une course sur une passerelle en verre et 16 secondes pour s’échapper.',
        'Un retrato de referencia, una carrera por un puente de cristal y 16 segundos para escapar.'),
      cta: t('Create from a reference', 'Créer avec une référence', 'Usar una referencia') },
    { mode: 'v2v', title: t('Edit', 'Modifier', 'Editar'), tease: t('Swap the lead', 'Changez de personnage', 'Cambia al protagonista'),
      media: demos.edit,
      posterAlt: t('A woman runs across the glass walkway.',
        'Une femme traverse la passerelle vitrée en courant.',
        'Una mujer corre por el puente de cristal.'),
      coverAlt: t('A gorilla in a jacket races across the glass walkway.',
        'Un gorille en veste traverse la passerelle vitrée en courant.',
        'Un gorila con chaqueta corre por el puente de cristal.'),
      description: t('Drag to see HappyWan replace the lead with a gorilla across every cut of the chase.',
        'Faites glisser le curseur. HappyWan remplace l’héroïne par un gorille d’un plan à l’autre.',
        'Mueve el control para ver cómo HappyWan cambia a la protagonista por un gorila en cada toma.'),
      cta: t('Edit your video', 'Modifier une vidéo', 'Editar tu video') },
    { mode: 'extend', title: t('Extend', 'Prolonger', 'Extender'), tease: t('Continue the scene', 'Imaginez la suite', 'Continúa la escena'),
      media: demos.extend,
      posterAlt: t('The clip resumes as the gorilla runs through smoke on the walkway.',
        'La scène reprend sur la passerelle où le gorille traverse un nuage de fumée.',
        'La escena continúa con el gorila corriendo entre el humo en el puente.'),
      coverAlt: t('The gorilla comes face to face with a birthday cake at a surprise party.',
        'Le gorille se retrouve nez à nez avec un gâteau d’anniversaire lors d’une fête surprise.',
        'El gorila se encuentra frente a un pastel de cumpleaños en una fiesta sorpresa.'),
      description: t('Watch the last shot of the edit, then see HappyWan add seven seconds beyond the blue doors.',
        'Retrouvez le dernier plan du montage. HappyWan ajoute sept secondes derrière les portes bleues.',
        'Mira la última toma editada y los siete segundos que HappyWan agrega al otro lado de las puertas azules.'),
      cta: t('Extend a clip', 'Prolonger un clip', 'Extender un clip') },
  ];
  return (
    <section className="mv-cuts" id="one-scene" data-expanded={open ?? 'none'} aria-labelledby="cuts-heading">
      <h2 className="sr-only" id="cuts-heading">{t('Create, edit or extend an AI video', 'Créer, modifier et prolonger une vidéo IA', 'Crea, edita y extiende un video con IA')}</h2>
      {chapters.map(({ mode, title, tease, media, coverAlt, posterAlt, cta, description }, index) => {
        const expanded = open === index;
        const href = `/app?engine=happywan&mode=${mode}&lang=${locale}`;
        return (
          <article className="mv-cut" id={index === 0 ? 'create' : undefined} key={mode} data-open={expanded}>
            <Image className="mv-cut-cover" src={media.cover} width={1200} height={676}
              sizes="(max-width: 767px) 100vw, (max-width: 980px) 584px, (max-width: 1690px) 61vw, 1024px"
              loading="lazy" fetchPriority="low" alt={coverAlt} aria-hidden={expanded} />
            <h3><button type="button" aria-expanded={expanded} aria-controls={'scene-' + mode}
              onClick={() => setOpen(expanded ? null : index)}>
              <span>{title}</span> <small>{tease}</small><ChevronDown size={34} aria-hidden />
            </button></h3>
            <div className="mv-stage" id={'scene-' + mode} hidden={!expanded}>
              {expanded && <ScenePlayer locale={locale} clip={media.clip} poster={media.poster}
                alt={posterAlt}
                layout={mode === 'v2v' ? 'stacked' : undefined}
                edited={mode === 'v2v' ? { src: media.cover, alt: coverAlt } : undefined} extension={mode === 'extend' ? birthday : undefined} />}
              <p>{description}</p>
              <div className="mv-actions">
                <Link prefetch={false} href={href} className="mv-action mv-light">{cta}</Link>
                <Link prefetch={false} href={href + '&assistant=milo'} className="mv-inline"><MessageCircle size={16} />{t('Prompt with Milo', 'Écrire avec Milo', 'Crear con Milo')}</Link>
              </div>
            </div>
          </article>
        );
      })}
    </section>
  );
}
