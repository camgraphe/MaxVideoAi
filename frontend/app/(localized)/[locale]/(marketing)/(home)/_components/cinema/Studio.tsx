import Image from 'next/image';
import { Suspense } from 'react';
import demos from '@/config/home-cinema-demos.json';
import type { CinemaPrices } from './pricing';
import { Link } from '@/i18n/navigation';
import type { Language } from './locale';
import { words } from './locale';
import { icons } from './reel';
import { Path } from './Paths';
import { StudioDemo } from './StudioDemo.client';

async function StudioQuote({ locale, prices }: Language & { prices: CinemaPrices }) {
  const t = words(locale);
  const { amount } = await prices('happywan-prime', '720p', true, 'ref2v', {
    durationSec: demos.studio.seconds, referenceImageCount: 1,
  });
  return amount ? (
    <>
      <b>{amount}</b>
      <small>{t('Example quote', 'Exemple de prix', 'Precio de ejemplo')}</small>
    </>
  ) : <small>{t('Check in Studio', 'Voir dans Studio', 'Ver en Studio')}</small>;
}

export function Studio({ locale, prices, showDemo }: Language & { prices: CinemaPrices; showDemo: boolean }) {
  const t = words(locale);
  const dialogue = [
    t('What would you like to make?', 'Que voulez-vous créer ?', '¿Qué quieres crear?'),
    t('A 14-second comedy in a local TV studio. The guest keeps talking as the set starts to rotate.',
      'Une comédie de 14 secondes sur un plateau télé. L’invité continue à parler pendant que le décor se met à tourner.',
      'Una comedia de 14 segundos en un canal local. El invitado sigue hablando mientras el set empieza a girar.'),
    t('Do you have a reference image for anyone in the scene?', 'Vous avez une image de référence pour l’un des personnages ?', '¿Tienes una imagen de referencia para algún personaje?'),
    t('Use this for the woman in the control room. Keep her glasses and green shirt.',
      'Voici la femme en régie. Garde ses lunettes et sa chemise verte.',
      'Esta es la mujer de la sala de control. Conserva sus lentes y su camisa verde.'),
    t('I’ll open on the broadcast, cut to the control room, then follow the guest onto the weather set, teacup in hand.',
      'On ouvre sur l’interview, on passe en régie, puis on suit l’invité jusqu’au plateau météo, sa tasse à la main.',
      'Abro con la entrevista, corto a la sala de control y sigo al invitado hasta el set del clima, con su taza en la mano.'),
  ];
  return (
    <section className="mv-panel mv-studio" id="studio" aria-labelledby="studio-title">
      <div className="mv-editorial">
        <p className="mv-kicker">MaxVideoAI Studio</p>
        <h2 className="mv-heading" id="studio-title">{t('Your creative studio in one chat.', 'Tout votre studio dans une conversation.', 'Todo tu estudio en un solo chat.')}</h2>
        <p>{t('Ask Milo to ', 'Demandez à Milo de ', 'Pídele a Milo que te ayude a ')}
          <Link href="/app/image" prefetch={false}>{t('create an image', 'créer une image', 'crear una imagen')}</Link>
          {t(', turn it into a video and ', ', de la transformer en vidéo et d’', ', convertirla en video y ')}
          <Link href="/app/audio" prefetch={false}>{t('add a voiceover', 'ajouter une voix off', 'agregar una voz en off')}</Link>
          {t('. Milo helps you turn a script into prompts and pick a model for each shot. Put the clips and audio together on one timeline.',
            '. Milo vous aide à rédiger un prompt pour chaque plan du scénario et à choisir le modèle adapté. Montez ensuite la vidéo et le son dans Studio.',
            '. Milo te ayuda a convertir tu guion en prompts y elegir un modelo para cada toma. Combina los clips y el audio en la misma línea de tiempo.')}</p>
        <small>{t('Milo’s help and media generation are billed separately. You approve each generation price.',
          'L’aide de Milo et la création de médias sont facturées séparément. Vous validez le prix avant chaque génération.',
          'La asistencia de Milo y la generación de contenido se cobran por separado. Tú apruebas el precio antes de generar.')}</small>
        <div className="mv-actions">
          <a className="mv-action" href={`/api/studio/marketing-entry?lang=${locale}`} data-analytics-event="cta_click" data-analytics-cta-location="home_conversation" data-analytics-cta-name="home_studio_open">
            {t('Open Studio', 'Ouvrir Studio', 'Abrir Studio')} <span aria-hidden>↗</span>
          </a>
          <Path locale={locale} className="mv-inline" href="/studio" data-analytics-event="cta_click" data-analytics-cta-location="home_conversation" data-analytics-cta-name="home_studio">
            {t('How Studio works', 'Découvrir Studio', 'Cómo funciona Studio')} <span aria-hidden>→</span>
          </Path>
        </div>
      </div>
      {showDemo ? (
        <StudioDemo locale={locale} dialogue={dialogue} mark={icons.logo}
          quote={<Suspense fallback={<small>…</small>}><StudioQuote locale={locale} prices={prices} /></Suspense>} />
      ) :
        <Path locale={locale} href="/studio">
          <Image
            src="/assets/studio/studio-conversation-preview.webp" width={1354} height={832}
            sizes="(max-width: 899px) 94vw, (max-width: 1328px) 57vw, 754px" loading="lazy"
            alt={t('A conversation with Milo in Studio', 'Une conversation avec Milo dans Studio', 'Una conversación con Milo en Studio')}
          />
        </Path>}
    </section>
  );
}
