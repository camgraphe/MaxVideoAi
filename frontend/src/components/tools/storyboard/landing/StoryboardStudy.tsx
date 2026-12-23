import React from 'react';
import { ArrowUpRight } from 'lucide-react';
import Image from 'next/image';
import type { AppLocale } from '@/i18n/locales';
import { StoryboardContinuationDemo } from './StoryboardContinuationDemo.client';
import { storyboardGuide } from './storyboard-guide';
import { drawExample } from './storyboard-draw';
import { walkthrough } from './storyboard-walkthrough';
import { ToolCitation } from '../../landing/ToolCitation';
import { STORYBOARD_FILMS } from '@/lib/storyboard-examples';
import styles from './storyboard-guide.module.css';

const copy = {
  en: {
    question: 'How do I turn a storyboard into a video?',
    answer: 'Use the full storyboard as an image reference. Give each panel a time range, a camera angle and one visible action. In the original High Tide edit, panel 4 runs from 5 to 6.5 seconds. The camera drops to the courier’s boots as she hits the water. In panel 5, she reaches the door.',
    note: 'Open each film to compare the original storyboard with the video. These are three separate productions.',
    titles: ['Vertical phone commercial', '3D animated sequence', 'Two actors at a bar'],
    cues: [
      'Compare the product silhouette across cuts. The prompt names the phone and asks for a clean frame without text.',
      'Read the short prompt, then check how much of the action comes from the storyboard itself.',
      'Follow the shot and reverse shot. The prompt assigns each line, pause and reaction to a specific character.',
    ],
  },
  fr: {
    question: 'Comment passer du storyboard à la vidéo ?',
    answer: 'Utilisez la planche entière comme référence. Attribuez un intervalle, un cadrage et une action visible à chaque case. Dans le montage initial de Marée haute, la case 4 va de 5 à 6,5 secondes. La caméra descend sur les bottes de la coursière qui frappe l’eau. La case 5 la montre à la porte du train.',
    note: 'Ouvrez chaque film pour comparer la planche d’origine et la vidéo. Les trois exemples sont indépendants. Les fiches sont en anglais.',
    titles: ['Publicité verticale pour un téléphone', 'Séquence animée en 3D', 'Dialogue au comptoir'],
    cues: [
      'Comparez la silhouette du téléphone entre les plans. Le prompt nomme le produit et demande une image sans texte.',
      'Lisez la consigne très courte et repérez les actions que la planche indique déjà.',
      'Suivez le champ et le contrechamp. Le prompt attribue à chaque personnage ses répliques, ses pauses et ses réactions.',
    ],
  },
  es: {
    question: '¿Cómo convierto un storyboard en video?',
    answer: 'Usa el storyboard completo como referencia. Asigna un intervalo, un encuadre y una acción visible a cada viñeta. En el montaje original de Marea alta, la viñeta 4 va del segundo 5 al 6,5. La cámara baja hasta las botas de la mensajera cuando pisa el agua. En la viñeta 5 llega a la puerta del tren.',
    note: 'Abre cada video y compáralo con su storyboard original. Son tres producciones independientes. Las fichas están en inglés.',
    titles: ['Anuncio vertical de un teléfono', 'Secuencia de animación 3D', 'Dos actores en un bar'],
    cues: [
      'Compara la silueta del teléfono entre cortes. El prompt nombra el producto y pide una imagen sin texto.',
      'Lee la breve instrucción y comprueba qué parte de la acción ya está en el storyboard.',
      'Sigue el plano y el contraplano. El prompt asigna cada frase, pausa y reacción a un personaje.',
    ],
  },
};

export function StoryboardStudy({ locale }: { locale: AppLocale }) {
  const c = copy[locale];
  const guide = storyboardGuide(locale);
  const story = drawExample(locale);
  return <>
    <StoryboardContinuationDemo story={story} copy={{ ...guide.player, ...walkthrough(locale), exampleLabel: guide.art,
      outputTitle: story.title, frameNotice: story.timing }} />
    <section className={styles.study} id="storyboard-to-video" aria-labelledby="storyboard-video-title">
      <h2 id="storyboard-video-title">{c.question}</h2>
      <p>{c.answer}</p>
      <p>{c.note}</p>
      <ToolCitation locale={locale} id="storyboard" fragment="storyboard-to-video"/>
      <div id="examples" className={styles.examples}>
        {STORYBOARD_FILMS.map((film, i) => <article key={film.path}>
          <a href={film.path} hrefLang="en">
            <div className={styles.poster}>
              <Image src={film.poster} alt="" fill sizes="(max-width: 760px) 94vw, (min-width: 1580px) 440px, 30vw" loading="lazy" />
            </div>
            <span>{film.settings}</span>
            <h3>{c.titles[i]} <ArrowUpRight size={19} aria-hidden /></h3>
          </a>
          <p>{c.cues[i]}</p>
        </article>)}
      </div>
    </section>
  </>;
}
