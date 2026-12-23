import React from 'react';
import { ArrowUpRight, ChevronDown } from 'lucide-react';
import type { AppLocale } from '@/i18n/locales';
import { shotTime, storyboardCuts } from '@/lib/storyboard-timing';
import { DEFAULT_STORYBOARD_DESTINATION } from '@/lib/storyboard-destinations';
import { previewStoryboardVideoPrompt } from '../_lib/storyboard-prompt-preview';
import { StoryboardContinuationDemo } from './StoryboardContinuationDemo.client';
import { storyboardGuide } from './storyboard-guide';
import { passengerExample } from './storyboard-passenger';
import { StoryboardPromptSample } from '../_components/StoryboardPromptSample.client';
import { STORYBOARD_FILMS } from '@/lib/storyboard-examples';
import type { StoryboardExample } from '@/lib/storyboard-example';
import styles from './storyboard-guide.module.css';

const copy = {
  en: {
    question: 'How do I turn a storyboard into a video?',
    answer: 'Use the full storyboard as an image reference. Give each panel a time range, a camera angle and one visible action. In High Tide, panel 4 runs from 5 to 6.5 seconds. The camera drops to the courier’s boots as she hits the water. In panel 5, she reaches the door.',
    sample: 'See the exact 10-second video prompt', copyPrompt: 'Copy prompt', copied: 'Copied', copyManually: 'Select the prompt and copy it manually.',
    plan: 'Read the six-shot example', edit: 'Edit this storyboard prompt',
    examples: 'Storyboard-to-video examples with prompts',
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
    answer: 'Utilisez la planche entière comme référence. Attribuez un intervalle, un cadrage et une action visible à chaque case. Dans Marée haute, la case 4 va de 5 à 6,5 secondes. La caméra descend sur les bottes de la coursière qui frappe l’eau. La case 5 la montre à la porte du train.',
    sample: 'Lire le prompt vidéo des 10 secondes', copyPrompt: 'Copier le prompt', copied: 'Copié', copyManually: 'Sélectionnez le prompt et copiez-le manuellement.',
    plan: 'Lire le découpage en six plans', edit: 'Modifier ce prompt de storyboard',
    examples: 'Du storyboard au film, avec les prompts',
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
    answer: 'Usa el storyboard completo como referencia. Asigna un intervalo, un encuadre y una acción visible a cada viñeta. La viñeta 4 va del segundo 5 al 6,5. La cámara baja hasta las botas de la mensajera cuando pisa el agua. En la viñeta 5 llega a la puerta del tren.',
    sample: 'Ver el prompt del video de 10 segundos', copyPrompt: 'Copiar prompt', copied: 'Copiado', copyManually: 'Selecciona el prompt y cópialo manualmente.',
    plan: 'Leer el ejemplo de seis planos', edit: 'Editar este prompt de storyboard',
    examples: 'Del storyboard al video con los prompts',
    note: 'Abre cada video y compáralo con su storyboard original. Son tres producciones independientes. Las fichas están en inglés.',
    titles: ['Anuncio vertical de un teléfono', 'Secuencia de animación 3D', 'Dos actores en un bar'],
    cues: [
      'Compara la silueta del teléfono entre cortes. El prompt nombra el producto y pide una imagen sin texto.',
      'Lee la breve instrucción y comprueba qué parte de la acción ya está en el storyboard.',
      'Sigue el plano y el contraplano. El prompt asigna cada frase, pausa y reacción a un personaje.',
    ],
  },
};

export function StoryboardStudy({ locale, scene }: { locale: AppLocale; scene: StoryboardExample }) {
  const c = copy[locale];
  const cuts = storyboardCuts(6);
  const prompt = previewStoryboardVideoPrompt({
    subject: scene.subject, action: '', directions: scene.directions, style: 'cinema', layout: 'visual',
    orientation: 'landscape', frameCount: 6, durationSec: 10, cuts, destination: DEFAULT_STORYBOARD_DESTINATION.id,
  });
  const guide = storyboardGuide(locale);
  const passenger = passengerExample(locale);
  const secondPrompt = previewStoryboardVideoPrompt({
    subject: passenger.subject, action: '', directions: [...passenger.shots], style: 'cinema', layout: 'visual',
    orientation: 'landscape', frameCount: 8, durationSec: 15, cuts: storyboardCuts(8), destination: DEFAULT_STORYBOARD_DESTINATION.id,
  });
  return <>
  <section className={styles.study} id="continue-storyboard" aria-labelledby="storyboard-continue-title">
    <div>
      <h2 id="storyboard-continue-title">{passenger.heading}</h2>
      <p>{passenger.answer}</p>
      <p className={styles.storyTiming}>{passenger.timing}</p>
      <details>
        <summary>{passenger.sample}<ChevronDown size={18} aria-hidden /></summary>
        <StoryboardPromptSample copy={c} text={secondPrompt} />
      </details>
    </div>
    <StoryboardContinuationDemo first={scene.directions} next={passenger.shots} title={passenger.title} alt={passenger.subject}
      copy={{ ...guide.player, exampleLabel: guide.art, outputTitle: passenger.title, series: scene.title, boardLabel: passenger.board,
        frameNotice: passenger.playLabel, playback: passenger.playback }} />
  </section>
  <section className={styles.study} id="storyboard-to-video" aria-labelledby="storyboard-video-title">
    <div>
      <h2 id="storyboard-video-title">{c.question}</h2>
      <p>{c.answer}</p>
      <details>
        <summary>{c.plan} <ChevronDown size={18} aria-hidden /></summary>
        <h3>{scene.title}</h3>
        <p>{scene.subject} {scene.notes}</p>
        <ol>{scene.shots.map((shot, i) => <li key={shot.src}><b>{i + 1}. {shotTime(cuts, i)} · {shot.label}</b> {shot.beat}</li>)}</ol>
        <a href={`/app/tools/storyboard?example=high-tide&lang=${locale}`} data-analytics-event="tool_cta_click"
          data-analytics-tool-name="storyboard" data-analytics-tool-surface="public" data-analytics-cta-location="shot_list">
          {c.edit}<ArrowUpRight size={18} aria-hidden />
        </a>
      </details>
      <details id="video-prompt">
        <summary>{c.sample}<ChevronDown size={18} aria-hidden /></summary>
        <StoryboardPromptSample copy={c} text={prompt} />
      </details>
    </div>
    <div id="examples" className={styles.examples}>
      <h2>{c.examples}</h2>
      <p>{c.note}</p>
      {STORYBOARD_FILMS.map((film, i) => <article key={film.path}>
        <h3><a href={film.path} hrefLang="en">{c.titles[i]} <ArrowUpRight size={18} aria-hidden /></a></h3>
        <span>{film.settings}</span>
        <p>{c.cues[i]}</p>
      </article>)}
    </div>
  </section>
  </>;
}
