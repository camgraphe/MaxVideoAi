import type { AppLocale } from '@/i18n/locales';

type Feature = { title: string; body: string };
export type StudioMarketingCopy = {
  meta: { title: string; description: string };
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
  faq: { title: string; items: { question: string; answer: string }[] };
  closing: { title: string; body: string };
};

const copy: Record<AppLocale, StudioMarketingCopy> = {
  en: {
    meta: { title: 'AI Video Studio for Scripts, Shots & Editing | MaxVideoAI', description: 'Turn an idea, photo or script into AI video clips in Studio. Plan a longer YouTube video, generate shots, add sound and ask Milo to edit the sequence in chat.' },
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
      { question: 'How do I make a longer YouTube video with AI?', answer: 'Give Milo a topic, an outline or a script. Ask for a storyboard and a rough budget. Generate the shots chapter by chapter and review them on the timeline. Each model has its own clip length limit.' },
      { question: 'Can I start with just a photo or a link?', answer: 'Yes. Upload a photo or paste a link to a public page, such as a product listing. With Standard or Max, you can also ask Milo to study a passage from a supported public YouTube video. Include a timestamp to point out the part you like.' },
      { question: 'Can I change a single shot?', answer: 'Select it on the timeline and describe the change in chat. You can shorten a clip, adjust the sound or ask Milo for a new take. Review the price before generating a replacement.' },
      { question: 'Can I use Milo for free?', answer: 'You can choose Milo Lite at no extra assistance fee and without a monthly quota. Request limits and service availability apply. You need a MaxVideoAI account to send a message.' },
      { question: 'How do Milo credits work?', answer: 'Milo Standard and Milo Max share your monthly included credits. You use these first, then any purchased credits you enable. Credits belong to your account, so new projects do not reset them.' },
      { question: 'What happens if I run out of credits?', answer: 'Switch to Lite or add a pack. You confirm each pack purchase from your MaxVideoAI balance. Purchased credits are cumulative. There is no automatic refill.' },
      { question: 'How much will my video cost?', answer: 'Ask Milo for an estimate based on your shots. Media generation is charged separately. You see the exact price for each generation and confirm it before work starts. You also see the price before any paid media analysis.' },
      { question: 'What can I download?', answer: 'Download each image, video or audio creation from your media library. Preview the sequence in Studio and use the individual files to finish the video in your usual editor.' },
      { question: 'Can I use MaxVideoAI in ChatGPT?', answer: 'Studio is where you talk to Milo inside MaxVideoAI. To use MaxVideoAI tools in ChatGPT or another supported assistant, connect via MCP. Each assistant keeps its own chat history.' },
    ] },
    closing: { title: 'Give your next idea some space.', body: 'Sign in or create an account, then start a new conversation in Studio.' },
  },
  fr: {
    meta: { title: 'Studio vidéo IA pour écrire, générer et monter | MaxVideoAI', description: 'Partez d’une idée, d’une photo ou d’un script. Avec Milo, préparez une vidéo YouTube en plusieurs scènes, générez les plans et ajustez le montage dans le chat.' },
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
      { question: 'Comment créer une vidéo YouTube de plusieurs minutes avec l’IA ?', answer: 'Partez d’un sujet, d’un plan ou d’un script. Demandez à Milo un storyboard et une estimation du budget. Générez les plans chapitre par chapitre et regardez le résultat sur la timeline. Chaque modèle a sa propre limite de durée par clip.' },
      { question: 'Une photo ou un lien suffisent-ils pour commencer ?', answer: 'Oui. Joignez une photo ou collez le lien d’une page publique, par exemple une fiche produit. Avec Standard ou Max, Milo peut aussi analyser un passage d’une vidéo YouTube publique compatible. Indiquez à quel moment commence le passage qui vous plaît.' },
      { question: 'Puis-je modifier un seul plan ?', answer: 'Sélectionnez le plan sur la timeline et décrivez la modification dans le chat. Vous pouvez raccourcir un clip, régler le son ou demander une autre prise. Milo vous présente le prix avant de générer un nouveau plan.' },
      { question: 'Puis-je utiliser Milo gratuitement ?', answer: 'Vous pouvez choisir Milo Lite sans frais d’assistance supplémentaires et sans quota mensuel, sous réserve des limites de requête et de la disponibilité du service. Un compte MaxVideoAI suffit pour envoyer un message.' },
      { question: 'Comment fonctionnent les crédits Milo ?', answer: 'Milo Standard et Milo Max partagent vos crédits mensuels inclus. Vous les utilisez avant les crédits achetés que vous activez. Les crédits sont liés à votre compte. Les nouveaux projets ne les réinitialisent pas.' },
      { question: 'Que faire si je n’ai plus de crédits ?', answer: 'Passez à Lite ou ajoutez un pack. Vous confirmez chaque achat de pack depuis votre solde MaxVideoAI. Les crédits achetés sont cumulables. Aucune recharge automatique.' },
      { question: 'Combien coûtera ma vidéo ?', answer: 'Demandez une estimation pour vos plans. La génération de médias est facturée séparément. Vous voyez le prix exact de chaque génération et vous le confirmez avant de la lancer. Vous voyez aussi le prix de toute analyse payante avant de donner votre accord.' },
      { question: 'Que puis-je télécharger ?', answer: 'Téléchargez chaque image, vidéo ou création audio depuis votre bibliothèque de médias. Vous pouvez regarder la séquence dans Studio. Pour obtenir un seul fichier vidéo, assemblez les clips dans votre logiciel de montage.' },
      { question: 'Comment utiliser MaxVideoAI avec ChatGPT ?', answer: 'Dans Studio, vous échangez avec Milo sur MaxVideoAI. Pour utiliser les outils de MaxVideoAI dans ChatGPT ou un autre assistant compatible, utilisez la connexion via MCP. Chaque assistant conserve son propre historique.' },
    ] },
    closing: { title: 'Faites de la place à votre prochaine idée.', body: 'Connectez-vous ou créez un compte, puis démarrez une nouvelle conversation dans Studio.' },
  },
  es: {
    meta: { title: 'Studio de video con IA para crear y editar | MaxVideoAI', description: 'Empieza con una idea, foto o guion. Planifica con Milo un video para YouTube, genera las tomas, añade audio y ajusta el montaje en el chat.' },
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
      { question: '¿Cómo hago un video de varios minutos para YouTube con IA?', answer: 'Dale a Milo un tema, un esquema o un guion. Pídele un storyboard y una estimación del costo. Genera las tomas por capítulos y revisa la secuencia en la línea de tiempo. Cada modelo tiene su propio límite de duración por clip.' },
      { question: '¿Puedo empezar con una foto o un enlace?', answer: 'Sí. Sube una foto o pega el enlace de una página pública, como una ficha de producto. Con Standard o Max, Milo también puede analizar un fragmento de un video público de YouTube compatible. Indica en qué momento empieza la parte que te gusta.' },
      { question: '¿Puedo cambiar una sola toma?', answer: 'Selecciónala en la línea de tiempo y describe el cambio en el chat. Puedes acortar el clip, ajustar el sonido o pedir otra toma. Milo te muestra el precio antes de generar la nueva versión.' },
      { question: '¿Puedo usar Milo gratis?', answer: 'Puedes elegir Milo Lite sin costo adicional de asistencia y sin cuota mensual. Se aplican límites de solicitud y disponibilidad del servicio. Necesitas una cuenta de MaxVideoAI para enviar mensajes.' },
      { question: '¿Cómo funcionan los créditos de Milo?', answer: 'Milo Standard y Milo Max comparten tus créditos mensuales incluidos. Los usas antes de los créditos comprados que actives. Los créditos son de tu cuenta. Los proyectos nuevos no los restablecen.' },
      { question: '¿Qué hago si me quedo sin créditos?', answer: 'Puedes usar Lite o añadir un pack. Confirmas cada compra de pack desde tu saldo MaxVideoAI. Los créditos comprados son acumulables. No hay ninguna recarga automática.' },
      { question: '¿Cuánto costará mi video?', answer: 'Pide a Milo una estimación para tus tomas. La generación de medios se cobra por separado. Ves el precio exacto de cada generación y lo confirmas antes de empezar. También verás el precio de cualquier análisis de pago antes de aceptarlo.' },
      { question: '¿Qué puedo descargar?', answer: 'Descarga cada imagen, video o creación de audio desde tu biblioteca. Puedes ver la secuencia en Studio. Para obtener un solo archivo de video, monta los clips en tu editor de video.' },
      { question: '¿Cómo puedo usar MaxVideoAI en ChatGPT?', answer: 'En Studio hablas con Milo dentro de MaxVideoAI. Para usar las herramientas de MaxVideoAI en ChatGPT u otro asistente compatible, conéctalo mediante MCP. Cada asistente conserva su propio historial.' },
    ] },
    closing: { title: 'Dale espacio a tu próxima idea.', body: 'Inicia sesión o crea una cuenta y empieza una nueva conversación en Studio.' },
  },
};

export function getStudioMarketingCopy(locale: AppLocale): StudioMarketingCopy {
  return copy[locale];
}
