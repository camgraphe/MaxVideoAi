import Image from 'next/image';
import { CopyPromptButton } from '@/components/CopyPromptButton';
import { chatGptReelExample } from '@/components/marketing/mcp/first-video-request';
import type { AppLocale } from '@/i18n/locales';
import { guideLabels, guideMediaPath } from '../_content/guide-presentation';

const shots = ['pottery-wheel', 'pottery-bowls', 'pottery-class'] as const;

const storyboard = {
  en: {
    title: 'A pottery Reel in three shots',
    label: 'Illustrated storyboard',
    copy: 'Copy shot',
    shots: [
      ['At the wheel', 'Start tight on the potter’s hands. Keep the rim of the clay bowl in focus as the wheel spins.'],
      ['The finished piece', 'Cut to a row of cobalt bowls. Move slowly across the glaze as it catches the window light.'],
      ['An open invitation', 'Pull back as the potter offers an empty stool. End with a spoken invitation to Saturday’s class.'],
    ],
  },
  fr: {
    title: 'Un Reel en trois plans dans un atelier de céramique',
    label: 'Découpage illustré',
    copy: 'Copier le plan',
    shots: [
      ['Sur le tour', 'Commence par un gros plan sur les mains. Garde le bord du bol bien net pendant que le tour tourne.'],
      ['Les bols émaillés', 'Passe aux bols bleu cobalt. Fais glisser la caméra le long des bols pour suivre les reflets de la fenêtre sur l’émail.'],
      ['Une place à prendre', 'Élargis le cadre quand la céramiste tire le tabouret. Termine en voix off par une invitation au cours du samedi.'],
    ],
  },
  es: {
    title: 'Un reel de cerámica en tres tomas',
    label: 'Guion gráfico ilustrado',
    copy: 'Copiar toma',
    shots: [
      ['En el torno', 'Abre con un primer plano de las manos. Mantén el borde del cuenco de barro en foco mientras gira el torno.'],
      ['Las piezas terminadas', 'Corta a una fila de cuencos azul cobalto. Sigue con la cámara el reflejo de la ventana en el esmalte.'],
      ['Un lugar en el taller', 'Abre el plano cuando la ceramista acerque un banco. Cierra con una invitación en voz en off a la clase del sábado.'],
    ],
  },
} as const;

export function ReelStoryboard({ locale }: { locale: AppLocale }) {
  const script = storyboard[locale];
  return (
    <section className="container-page reel-board" aria-labelledby="reel-title">
      <div className="reel-intro">
        <div>
          <span>{script.label}</span>
          <h3 id="reel-title">{script.title}</h3>
        </div>
        <p>{chatGptReelExample[locale]}</p>
      </div>
      <ol>
        {script.shots.map(([title, prompt], index) => (
          <li key={shots[index]}>
            <Image
              src={`${guideMediaPath}/${shots[index]}.webp`}
              alt="" aria-hidden="true"
              width={880}
              height={495}
              sizes="(max-width: 700px) 36vw, (max-width: 1280px) 31vw, 400px"
              loading="lazy"
            />
            <h4><span aria-hidden="true">0{index + 1}</span> {title}</h4>
            <p>{prompt}</p>
            <CopyPromptButton prompt={prompt} copyLabel={`${script.copy} ${index + 1}`} copiedLabel={guideLabels[locale].copied} />
          </li>
        ))}
      </ol>
    </section>
  );
}
