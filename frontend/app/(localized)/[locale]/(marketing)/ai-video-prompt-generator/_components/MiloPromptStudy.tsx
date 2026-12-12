import Image from 'next/image';
import { ArrowUpRight, Play } from 'lucide-react';
import { CopyPromptButton } from '@/components/CopyPromptButton';
import { magiWatchExample as film } from '@/config/magi-watch-example';
import type { AppLocale } from '@/i18n/locales';
import styles from './milo-prompt-study.module.css';

const studies = {
  en: {
    title: 'Two photos. One watch commercial.',
    description: 'In The Last Second, one photo defines the watch. The other shows who’s wearing it. Tell the model which details to keep from each.',
    labels: ['The watch', 'The driver'],
    referenceAlt: ['A watch with a dark dial and an orange strap.', 'A driver in a burgundy jacket.'],
    posterAlt: 'A copper convertible at a desert crossroads.',
    sample: 'A shorter prompt to try',
    prompt: 'At a desert crossroads, the driver from Image 2 checks the watch from Image 1. Cut from her face to the dial. Keep the strap and markings unchanged.',
    copy: 'Copy prompt', copied: 'Copied',
    watch: 'Watch the ad and see the original prompt',
  },
  fr: {
    title: 'Deux photos pour un film publicitaire.',
    description: 'Dans The Last Second, les deux références sont une photo de la montre et un portrait de la conductrice. Précisez les détails à conserver pour chaque référence.',
    labels: ['La montre', 'La conductrice'],
    referenceAlt: ['Une montre au cadran sombre et au bracelet orange.', 'Une conductrice en veste bordeaux.'],
    posterAlt: 'Un cabriolet cuivré à la croisée de deux routes dans le désert.',
    sample: 'Un prompt court à essayer',
    prompt: 'À un carrefour en plein désert, la conductrice de la photo 2 regarde la montre de la photo 1. Passez de son visage à un gros plan du cadran. Gardez le bracelet et les inscriptions à l’identique.',
    copy: 'Copier le prompt', copied: 'Copié',
    watch: 'Voir le film et le prompt original',
  },
  es: {
    title: 'Dos fotos para un anuncio de video.',
    description: 'Dale una función a cada referencia. En The Last Second, la primera foto define el diseño del reloj y la segunda, los rasgos de la conductora.',
    labels: ['El reloj', 'La conductora'],
    referenceAlt: ['Un reloj con esfera oscura y correa naranja.', 'Una conductora con chaqueta color vino.'],
    posterAlt: 'Un convertible de color cobre en un cruce de caminos en el desierto.',
    sample: 'Prueba este prompt corto',
    prompt: 'En un cruce en el desierto, la conductora de la foto 2 mira el reloj de la foto 1. Pasa de su rostro a un primer plano de la esfera. Conserva la correa y las marcas del reloj.',
    copy: 'Copiar prompt', copied: 'Copiado',
    watch: 'Ver el anuncio y el prompt original',
  },
} as const;

export function MiloPromptStudy({ locale }: { locale: AppLocale }) {
  const study = studies[locale];
  return (
    <section className={styles.study} aria-labelledby="milo-study">
      <div>
        <h2 id="milo-study">{study.title}</h2>
        <p>{study.description}</p>
        <div className={styles.references}>
          {film.references.map(({ src, width, height }, index) => (
            <figure key={src}>
              <Image src={src} width={width} height={height} alt={study.referenceAlt[index]} sizes="58px" loading="lazy" fetchPriority="low" />
              <figcaption><span>0{index + 1}</span> {study.labels[index]}</figcaption>
            </figure>
          ))}
        </div>
        <h3>{study.sample}</h3>
        <blockquote>{study.prompt}</blockquote>
        <CopyPromptButton prompt={study.prompt} copyLabel={study.copy} copiedLabel={study.copied} />
      </div>
      <a href={film.watch} className={styles.film}>
        <div>
          <Image
            src={film.poster}
            alt={study.posterAlt}
            width={960}
            height={540}
            sizes="(max-width: 800px) 94vw, (max-width: 1280px) 50vw, 630px"
            loading="lazy"
            fetchPriority="low"
          />
          <span><Play aria-hidden size={16} fill="currentColor" />{film.title}</span>
          <small>MAGI-2 · {film.duration} s</small>
        </div>
        <strong>{study.watch} <ArrowUpRight aria-hidden size={17} /></strong>
      </a>
    </section>
  );
}
