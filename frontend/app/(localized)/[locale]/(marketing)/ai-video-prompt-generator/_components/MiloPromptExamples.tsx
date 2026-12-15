import NextLink from 'next/link';
import type { AppLocale } from '@/i18n/locales';
import { promptStudyLinks } from '@/lib/examples/prompt-films';
import styles from './milo-marketing.module.css';

const copy = {
  en: {
    title: 'How do I adapt a video prompt with Milo?',
    guide: 'Open a clip and read its original prompt. Choose what to keep, then ask Milo in Studio for one change. If the scene relies on a reference image, bring your own.',
    timing: '“Keep the docking scene. Can we delay the first line until we see who’s in the pod?”',
    camera: '“Keep the route on my map. How can I make the camera dip just before it reaches the bridge?”',
    dialogue: '“Keep the five shots and the hug. Can the last line play over a close-up of the case?”',
  },
  fr: {
    title: 'Comment adapter un prompt vidéo avec Milo ?',
    guide: 'Ouvrez un film et lisez son prompt original. Choisissez ce que vous voulez garder, puis demandez un changement précis à Milo dans Studio. Si le plan dépend d’une image de référence, ajoutez la vôtre.',
    timing: '« Garde la scène d’amarrage. Peux-tu retarder la première réplique jusqu’à ce qu’on voie qui est dans la capsule ? »',
    camera: '« Garde le trajet indiqué sur ma carte. Comment faire plonger la caméra juste avant le pont ? »',
    dialogue: '« Garde les cinq plans et l’étreinte. Peut-on entendre la dernière réplique sur un gros plan de l’étui ? »',
  },
  es: {
    title: '¿Cómo adapto un prompt de video con Milo?',
    guide: 'Abre un video y lee el prompt original. Elige qué quieres conservar y pídele a Milo un cambio concreto en Studio. Si el plano depende de una imagen de referencia, añade la tuya.',
    timing: '«Conserva la escena de acoplamiento. ¿Podemos retrasar la primera frase hasta que veamos quién está en la cápsula?»',
    camera: '«Mantén la ruta de mi mapa. ¿Cómo hago que la cámara descienda en picado justo antes del puente?»',
    dialogue: '«Conserva los cinco planos y el abrazo. ¿Podemos oír la última frase en un primer plano del estuche?»',
  },
};

export function MiloPromptExamples({ locale }: { locale: AppLocale }) {
  const text = copy[locale];
  return <section className={styles.filmExamples} aria-labelledby="milo-film-examples">
    <h2 id="milo-film-examples">{text.title}</h2>
    <p>{text.guide}</p>
    <ul>{promptStudyLinks(locale).map(({ href, label, topic }) =>
      <li key={href}>
        <NextLink href={href} prefetch={false} data-analytics-event="cta_click"
          data-analytics-cta-name="view_example_details" data-analytics-cta-location="milo_examples">{label}</NextLink>
        <span>{text[topic]}</span>
      </li>
    )}</ul>
  </section>;
}
