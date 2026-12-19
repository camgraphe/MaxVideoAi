import type { AppLocale } from '@/i18n/locales';

type Feature = { title: string; body: string };
export type StudioMarketingCopy = {
  meta: { title: string; description: string; image: string; imageAlt: string };
  eyebrow: string;
  title: string;
  introduction: string;
  primaryCta: string;
  secondaryCta: string;
  accessNote: string;
  costNote: string;
  brief: { label: string; body: string };
  imageAlt: string;
  imageCaption: string;
  workflow: { eyebrow: string; title: string; steps: Feature[] };
  capabilities: { title: string; items: Feature[] };
  control: { title: string; body: string };
  mcp: { title: string; body: string; cta: string };
  faq: { title: string; items: { question: string; answer: string; guide?: { path: string; label: string } }[] };
  closing: { title: string; body: string };
};

const copy: Record<AppLocale, StudioMarketingCopy> = {
  en: {
    meta: {
      title: 'Make Long AI Videos and Short Films | MaxVideoAI Studio',
      description: 'Plan a YouTube video, make a music video or turn a product page into an ad. Generate shots from references and edit one scene at a time in chat with Milo.',
      image: '/assets/studio/directing/studio-share.jpg',
      imageAlt: 'MaxVideoAI Studio. Two characters in a getaway car in Every Floor.',
    },
    eyebrow: 'MaxVideoAI Studio',
    title: 'Create, edit, explore.\nJust ask Milo.',
    introduction: 'Turn your ideas into AI videos, images and audio. Milo handles the prompts and brings the tools together in one conversation.',
    primaryCta: 'Open Studio', secondaryCta: 'Explore the workflow',
    accessNote: 'Sign in or create a MaxVideoAI account to start a conversation in Studio.',
    costNote: 'Milo Standard and Max share included and purchased assistance credits. Media generation has its own quote to review and confirm.',
    brief: { label: 'A brief to try', body: 'A quiet product scene by the water. Help me refine the light and prepare one short clip. Show me the model, settings and exact quote. Do not generate until I approve.' },
    imageAlt: 'Studio workspace with a central creative conversation, visual references and a sequence timeline',
    imageCaption: 'Studio with example media.',
    workflow: { eyebrow: 'From the first thought to the next frame', title: 'Your brief sets the pace.', steps: [
      { title: 'Start with your idea', body: 'Describe what you want to create or change. Milo develops the prompt with you. Add a reference from your media library whenever it helps.' },
      { title: 'Refine and review the quote', body: 'Let Milo develop the prompt. Review the model, references, settings and current exact price before choosing to generate.' },
      { title: 'Approve and keep the media', body: 'Confirm the generation quote to start creating. When it completes, download the individual image or clip from your media library.' },
    ] },
    capabilities: { title: 'Room to explore. Tools to shape your idea.', items: [
      { title: 'A conversation with context', body: 'Keep the creative discussion alongside project references and results. An idea, a prompt or a single image can be the whole project.' },
      { title: 'Images, clips and sound', body: 'Create images, extend or reshape clips, and work on voices, music and sound. Studio offers compatible models and reference options, with a separate quote for each creation.' },
      { title: 'A sequence you can shape', body: 'Bring ready media into the conversational timeline and adjust the cut. Download individual creations from your media library.' },
    ] },
    control: { title: 'The next paid step stays yours.', body: 'Review the model, settings and exact price before confirming each generation. Changing a request can change its quote.' },
    mcp: { title: 'Already working with an assistant?', body: 'The MaxVideoAI MCP connection brings current model facts, quotes and generation recovery into supported assistant workflows. Setup and verified capabilities vary by host.', cta: 'Explore assistant connections' },
    faq: { title: 'Before you start', items: [
      { question: 'How do I make a long AI video for YouTube?', answer: 'A clip’s length depends on the model. For a video that runs several minutes, give Milo a script or topic, ask for a storyboard and generate the shots in chapters. Review them on the timeline and replace only the takes you want to change.',
        guide: { path: '/ai-video-engines/best-for/multi-shot-video', label: 'Compare models for multi-shot video' } },
      { question: 'How many shots do I need for a three-minute video?', answer: 'Three minutes is 180 seconds. At six usable seconds per shot, you need 30 shots. If you already have a minute of footage, the remaining 120 seconds take 20 shots at that pace. Allow for extra takes when you estimate the cost.' },
      { question: 'Can I make a music video from my own song?', answer: 'Yes. Share the lyrics or select up to 30 seconds of audio for Milo to analyze. Start with the chorus, choose a visual style and generate a few shots. Use the same references for the verses and adjust the timing on the timeline.' },
      { question: 'Can I start with a website or a YouTube link?', answer: 'Paste the URL of a public product page. Milo can use the description to plan an ad if the page is accessible. Attach your own product photos for visual reference. With Standard or Max, you can also ask Milo to review part of a supported public YouTube video. Include a timestamp.' },
      { question: 'Can I reuse a character across episodes?', answer: 'Save a clear portrait and a full-body reference. Reuse them with a model that supports image references. For each new scene, tell Milo which features, costume and colors to keep. Check the first shot before making the rest of the episode.',
        guide: { path: '/blog/how-to-create-consistent-ai-characters', label: 'Keep characters consistent across shots' } },
      { question: 'How do I edit a video with AI in Studio?', answer: 'Ask Milo to put your clips in order on the timeline. Select a shot and say “Cut the first two seconds.” You can also move a shot or lower the music. Preview the edit in the same conversation.' },
      { question: 'Can I change one part of an existing video with AI?', answer: 'Upload the clip or select a shot you generated. Describe the change, such as a new setting, and tell Milo what to keep. Add a reference image if you have one. Approve the price for a new take, then choose whether to replace the original shot.' },
      { question: 'Can I use Milo for free?', answer: 'Generating videos, images or audio costs extra in every mode. You can choose Milo Lite at no extra assistance fee and without a monthly quota. Request limits and service availability apply. You need a MaxVideoAI account to send a message.' },
      { question: 'How do Milo credits work?', answer: 'Milo credits pay for assistance with prompts, planning and edits. Milo Standard and Milo Max share your monthly included credits. You use these first, then any purchased credits you enable. Credits belong to your account, so new projects do not reset them.' },
      { question: 'What happens if I run out of credits?', answer: 'Switch to Lite or add a pack. You confirm each pack purchase from your MaxVideoAI balance. Purchased credits are cumulative. There is no automatic refill.' },
      { question: 'How much will my video cost?', answer: 'Ask Milo for an estimate based on your shots. Media generation is charged separately. You see the exact price for each generation and confirm it before work starts. You also see the price before any paid media analysis.',
        guide: { path: '/pricing', label: 'See video generation prices' } },
      { question: 'What can I download?', answer: 'Download each image, video or audio creation from your media library. Preview the sequence in Studio and use the individual files to finish the video in your usual editor.' },
      { question: 'Can I use MaxVideoAI in ChatGPT?', answer: 'Studio is where you talk to Milo inside MaxVideoAI. To use MaxVideoAI tools in ChatGPT or another supported assistant, connect via MCP. Each assistant keeps its own chat history.' },
    ] },
    closing: { title: 'Give your next idea some space.', body: 'Sign in or create an account, then start a new conversation in Studio.' },
  },
  fr: {
    meta: {
      title: 'Créer une vidéo longue avec l’IA | MaxVideoAI Studio',
      description: 'Préparez une vidéo YouTube, un clip musical ou une publicité à partir de votre site. Générez les plans avec vos références et ajustez le montage avec Milo.',
      image: '/assets/studio/directing/studio-share.jpg',
      imageAlt: 'MaxVideoAI Studio. Les deux personnages en voiture dans Every Floor.',
    },
    eyebrow: 'MaxVideoAI Studio', title: 'Créez, modifiez, explorez.\nDemandez à Milo.',
    introduction: 'Transformez vos idées en vidéos, images et audio grâce à l’IA. Milo s’occupe des prompts et réunit les outils dans une seule conversation.',
    primaryCta: 'Ouvrir Studio', secondaryCta: 'Découvrir le parcours',
    accessNote: 'Connectez-vous ou créez un compte MaxVideoAI pour démarrer une conversation dans Studio.',
    costNote: 'Milo Standard et Max partagent les crédits d’assistance inclus et achetés. Chaque génération de médias a son devis à vérifier et confirmer.',
    brief: { label: 'Un brief pour commencer', body: 'Une scène produit calme au bord de l’eau. Aide-moi à affiner la lumière et à préparer un clip court. Présente le modèle, les réglages et le devis exact. Ne génère rien sans mon accord.' },
    imageAlt: 'Interface Studio avec une conversation créative centrale, des références visuelles et une timeline',
    imageCaption: 'Studio avec des médias d’exemple.',
    workflow: { eyebrow: 'De la première idée au prochain plan', title: 'Votre brief donne le rythme.', steps: [
      { title: 'Partez de votre idée', body: 'Décrivez ce que vous voulez créer ou modifier. Milo développe le prompt avec vous. Ajoutez une référence de votre bibliothèque si elle précise votre intention.' },
      { title: 'Affinez et vérifiez le devis', body: 'Laissez Milo développer le prompt. Vérifiez le modèle, les références, les réglages et le prix exact actuel avant de décider de générer.' },
      { title: 'Validez et conservez le média', body: 'Confirmez le devis pour lancer la création. Une fois terminée, téléchargez l’image ou le clip individuel depuis votre bibliothèque de médias.' },
    ] },
    capabilities: { title: 'De l’espace pour explorer. Des outils pour façonner votre idée.', items: [
      { title: 'Une conversation en contexte', body: 'Gardez l’échange créatif aux côtés des références et résultats du projet. Une idée, un prompt ou une image peut constituer le projet entier.' },
      { title: 'Images, clips et son', body: 'Créez des images, prolongez ou transformez vos clips, et travaillez les voix, la musique et le son. Studio propose les modèles et références compatibles, avec un devis distinct pour chaque création.' },
      { title: 'Une séquence à votre main', body: 'Placez vos médias prêts dans la timeline de la conversation et ajustez le montage. Téléchargez vos créations individuelles depuis votre bibliothèque de médias.' },
    ] },
    control: { title: 'Vous décidez de la prochaine étape payante.', body: 'Vérifiez le modèle, les réglages et le prix exact avant de confirmer chaque génération. Une modification de la demande peut changer son devis.' },
    mcp: { title: 'Vous travaillez déjà avec un assistant ?', body: 'La connexion MCP MaxVideoAI apporte les informations actuelles des modèles, les devis et la récupération des générations dans les parcours compatibles. La configuration et les capacités vérifiées dépendent de l’hôte.', cta: 'Découvrir les connexions aux assistants' },
    faq: { title: 'Avant de commencer', items: [
      { question: 'Comment créer une vidéo YouTube de plusieurs minutes avec l’IA ?', answer: 'Chaque modèle limite la durée d’un plan. Donnez à Milo un sujet ou un script, demandez un storyboard et générez les plans chapitre par chapitre. Regardez la séquence sur la timeline et reprenez seulement les plans à modifier.',
        guide: { path: '/ai-video-engines/best-for/multi-shot-video', label: 'Comparer les modèles pour plusieurs plans' } },
      { question: 'Combien de plans prévoir pour une vidéo de trois minutes ?', answer: 'Trois minutes représentent 180 secondes. Avec six secondes utiles par plan, comptez 30 plans. Si vous avez déjà une minute de vidéo, il reste 120 secondes à couvrir, soit 20 plans au même rythme. Prévoyez une marge pour les reprises.' },
      { question: 'Comment créer un clip à partir de ma musique ?', answer: 'Partagez les paroles ou choisissez jusqu’à 30 secondes de musique à faire analyser par Milo. Commencez par le refrain, définissez le style et générez quelques plans. Réutilisez vos références pour les couplets et ajustez le rythme sur la timeline.' },
      { question: 'Puis-je partir de mon site ou d’un lien YouTube ?', answer: 'Collez l’adresse publique de votre fiche produit. Si Milo accède à la page, il peut utiliser sa description pour préparer une publicité. Joignez vos photos en référence. Avec Standard ou Max, Milo peut aussi analyser un passage d’une vidéo YouTube publique compatible. Indiquez où commence le passage.' },
      { question: 'Comment garder le même personnage dans une mini-série ?', answer: 'Gardez un portrait net et une photo en pied. Réutilisez-les avec un modèle qui accepte les images de référence. Précisez à Milo quels traits, vêtements et couleurs conserver. Vérifiez le premier plan avant de poursuivre l’épisode.',
        guide: { path: '/blog/how-to-create-consistent-ai-characters', label: 'Garder un personnage cohérent entre les plans' } },
      { question: 'Comment monter une vidéo avec l’IA dans Studio ?', answer: 'Demandez à Milo d’assembler les plans dans l’ordre souhaité. Cliquez sur un plan de la timeline et dites « Coupe les deux premières secondes ». Vous pouvez aussi déplacer un plan ou baisser la musique. Regardez le montage dans la même conversation.' },
      { question: 'Comment modifier une vidéo existante avec l’IA ?', answer: 'Importez votre vidéo ou sélectionnez un plan déjà généré. Précisez ce qui doit changer, par exemple le décor, et ce que vous voulez garder. Vous pouvez ajouter une image de référence. Validez le prix de la nouvelle prise, puis décidez si elle remplace le plan d’origine.' },
      { question: 'Puis-je utiliser Milo gratuitement ?', answer: 'Générer une vidéo, une image ou du son est payant dans les trois modes. Vous pouvez choisir Milo Lite sans frais d’assistance supplémentaires et sans quota mensuel, sous réserve des limites de requête et de la disponibilité du service. Un compte MaxVideoAI suffit pour envoyer un message.' },
      { question: 'Comment fonctionnent les crédits Milo ?', answer: 'Les crédits Milo couvrent l’aide au prompt, à la préparation et au montage. Milo Standard et Milo Max partagent vos crédits mensuels inclus. Vous les utilisez avant les crédits achetés que vous activez. Les crédits sont liés à votre compte. Les nouveaux projets ne les réinitialisent pas.' },
      { question: 'Que faire si je n’ai plus de crédits ?', answer: 'Passez à Lite ou ajoutez un pack. Vous confirmez chaque achat de pack depuis votre solde MaxVideoAI. Les crédits achetés sont cumulables. Aucune recharge automatique.' },
      { question: 'Combien coûtera ma vidéo ?', answer: 'Demandez une estimation pour vos plans. La génération de médias est facturée séparément. Vous voyez le prix exact de chaque génération et vous le confirmez avant de la lancer. Vous voyez aussi le prix de toute analyse payante avant de donner votre accord.',
        guide: { path: '/pricing', label: 'Voir les tarifs de génération vidéo' } },
      { question: 'Que puis-je télécharger ?', answer: 'Téléchargez chaque image, vidéo ou création audio depuis votre bibliothèque de médias. Vous pouvez regarder la séquence dans Studio. Pour obtenir un seul fichier vidéo, assemblez les clips dans votre logiciel de montage.' },
      { question: 'Comment utiliser MaxVideoAI avec ChatGPT ?', answer: 'Dans Studio, vous échangez avec Milo sur MaxVideoAI. Pour utiliser les outils de MaxVideoAI dans ChatGPT ou un autre assistant compatible, utilisez la connexion via MCP. Chaque assistant conserve son propre historique.' },
    ] },
    closing: { title: 'Faites de la place à votre prochaine idée.', body: 'Connectez-vous ou créez un compte, puis démarrez une nouvelle conversation dans Studio.' },
  },
  es: {
    meta: {
      title: 'Crea videos largos con IA | MaxVideoAI Studio',
      description: 'Crea videos para YouTube, videoclips o anuncios a partir de tu web. Genera tomas con tus referencias y ajusta cada escena en el chat con Milo.',
      image: '/assets/studio/directing/studio-share.jpg',
      imageAlt: 'MaxVideoAI Studio. Los dos protagonistas en el coche de Every Floor.',
    },
    eyebrow: 'MaxVideoAI Studio', title: 'Crea, edita, explora.\nSolo pídeselo a Milo.',
    introduction: 'Crea videos, imágenes y audio con IA. Milo se encarga de los prompts y reúne las herramientas en una sola conversación.',
    primaryCta: 'Abrir Studio', secondaryCta: 'Explorar el proceso',
    accessNote: 'Inicia sesión o crea una cuenta de MaxVideoAI para empezar una conversación en Studio.',
    costNote: 'Milo Standard y Max comparten los créditos de asistencia incluidos y comprados. Cada generación de medios tiene su propio presupuesto para revisar y confirmar.',
    brief: { label: 'Un brief para empezar', body: 'Una escena de producto tranquila junto al agua. Ayúdame a definir la luz y preparar un clip corto. Muéstrame el modelo, los ajustes y el precio exacto. No generes hasta que lo apruebe.' },
    imageAlt: 'Interfaz de Studio con una conversación creativa central, referencias visuales y una línea de tiempo',
    imageCaption: 'Studio con medios de ejemplo.',
    workflow: { eyebrow: 'De la primera idea al siguiente plano', title: 'Tu idea marca el ritmo.', steps: [
      { title: 'Empieza con tu idea', body: 'Describe lo que quieres crear o cambiar. Milo desarrolla el prompt contigo. Añade una referencia de tu biblioteca cuando te ayude.' },
      { title: 'Define y revisa el precio', body: 'Deja que Milo desarrolle el prompt. Revisa el modelo, las referencias, los ajustes y el precio exacto actual antes de decidir si quieres generar.' },
      { title: 'Aprueba y conserva el medio', body: 'Confirma el precio para empezar a crear. Cuando termine, descarga la imagen o el clip individual desde tu biblioteca de medios.' },
    ] },
    capabilities: { title: 'Espacio para explorar. Herramientas para dar forma a tu idea.', items: [
      { title: 'Una conversación con contexto', body: 'Mantén el diálogo creativo junto a las referencias y los resultados del proyecto. Una idea, un prompt o una imagen puede ser todo el proyecto.' },
      { title: 'Imágenes, clips y sonido', body: 'Crea imágenes, prolonga o transforma tus clips y trabaja con voces, música y sonido. Studio propone modelos y referencias compatibles, con un presupuesto separado para cada creación.' },
      { title: 'Una secuencia a tu manera', body: 'Lleva los medios listos a la línea de tiempo de la conversación y ajusta el montaje. Descarga tus creaciones individuales desde tu biblioteca de medios.' },
    ] },
    control: { title: 'El siguiente paso de pago lo decides tú.', body: 'Revisa el modelo, los ajustes y el precio exacto antes de confirmar cada generación. Cambiar una petición puede cambiar su presupuesto.' },
    mcp: { title: '¿Ya trabajas con un asistente?', body: 'La conexión MCP de MaxVideoAI lleva información actual de modelos, presupuestos y recuperación de generaciones a los flujos compatibles. La configuración y las capacidades verificadas varían según el cliente.', cta: 'Explorar conexiones con asistentes' },
    faq: { title: 'Antes de empezar', items: [
      { question: '¿Cómo hago un video largo con IA para YouTube?', answer: 'Cada modelo limita la duración de cada clip. Dale a Milo un tema o un guion, pídele un storyboard y genera las tomas por capítulos. Revisa la secuencia en la línea de tiempo y cambia solo las tomas que quieras mejorar.',
        guide: { path: '/ai-video-engines/best-for/multi-shot-video', label: 'Comparar modelos para varias tomas' } },
      { question: '¿Cuántas tomas necesito para un video de tres minutos?', answer: 'Tres minutos son 180 segundos. Si aprovechas seis segundos de cada toma, necesitas 30 tomas. Si ya tienes un minuto de video, quedan 120 segundos, unas 20 tomas al mismo ritmo. Deja un margen para las repeticiones.' },
      { question: '¿Cómo hago un videoclip con mi propia canción?', answer: 'Comparte la letra o elige hasta 30 segundos de audio para que Milo los analice. Empieza por el estribillo, elige el estilo visual y genera unas tomas. Reutiliza tus referencias en las estrofas y ajusta el ritmo en la línea de tiempo.' },
      { question: '¿Puedo empezar con mi web o un enlace de YouTube?', answer: 'Pega la URL pública de tu página de producto. Si Milo puede leerla, usará la descripción para preparar un anuncio. Añade tus propias fotos como referencia. Con Standard o Max, también puedes pedirle que revise un fragmento de un video público de YouTube compatible. Indica el momento de inicio.' },
      { question: '¿Cómo mantengo un personaje a lo largo de una miniserie?', answer: 'Guarda un retrato nítido y una foto de cuerpo entero. Reutilízalos con un modelo que acepte imágenes de referencia. Indica a Milo qué rasgos, prendas y colores conservar. Revisa la primera toma antes de continuar el episodio.',
        guide: { path: '/blog/how-to-create-consistent-ai-characters', label: 'Mantener el aspecto del personaje entre tomas' } },
      { question: '¿Cómo editar un video con IA en Studio?', answer: 'Pide a Milo que ordene tus clips en la línea de tiempo. Selecciona una toma y dile «Corta los dos primeros segundos». También puedes mover una toma o bajar la música. Revisa el montaje en la misma conversación.' },
      { question: '¿Cómo modificar un video existente con IA?', answer: 'Sube el video o elige una toma que hayas generado. Describe qué quieres cambiar, como el fondo, y qué quieres conservar. Puedes añadir una imagen de referencia. Aprueba el precio de la nueva toma y decide si quieres sustituir la original.' },
      { question: '¿Puedo usar Milo gratis?', answer: 'Generar videos, imágenes o audio se cobra aparte en todos los modos. Puedes elegir Milo Lite sin costo adicional de asistencia y sin cuota mensual. Se aplican límites de solicitud y disponibilidad del servicio. Necesitas una cuenta de MaxVideoAI para enviar mensajes.' },
      { question: '¿Cómo funcionan los créditos de Milo?', answer: 'Los créditos de Milo cubren la ayuda con prompts, planificación y montaje. Milo Standard y Milo Max comparten tus créditos mensuales incluidos. Los usas antes de los créditos comprados que actives. Los créditos son de tu cuenta. Los proyectos nuevos no los restablecen.' },
      { question: '¿Qué hago si me quedo sin créditos?', answer: 'Puedes usar Lite o añadir un pack. Confirmas cada compra de pack desde tu saldo MaxVideoAI. Los créditos comprados son acumulables. No hay ninguna recarga automática.' },
      { question: '¿Cuánto costará mi video?', answer: 'Pide a Milo una estimación para tus tomas. La generación de medios se cobra por separado. Ves el precio exacto de cada generación y lo confirmas antes de empezar. También verás el precio de cualquier análisis de pago antes de aceptarlo.',
        guide: { path: '/pricing', label: 'Ver los precios de generación de video' } },
      { question: '¿Qué puedo descargar?', answer: 'Descarga cada imagen, video o creación de audio desde tu biblioteca. Puedes ver la secuencia en Studio. Para obtener un solo archivo de video, monta los clips en tu editor de video.' },
      { question: '¿Cómo puedo usar MaxVideoAI en ChatGPT?', answer: 'En Studio hablas con Milo dentro de MaxVideoAI. Para usar las herramientas de MaxVideoAI en ChatGPT u otro asistente compatible, conéctalo mediante MCP. Cada asistente conserva su propio historial.' },
    ] },
    closing: { title: 'Dale espacio a tu próxima idea.', body: 'Inicia sesión o crea una cuenta y empieza una nueva conversación en Studio.' },
  },
};

export function getStudioMarketingCopy(locale: AppLocale): StudioMarketingCopy {
  return copy[locale];
}
