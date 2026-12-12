import type { AppLocale } from '@/i18n/locales';
import { words } from './locale';

export function questions(locale: AppLocale) {
  const t = words(locale);
  const items = [
    {
      question: t('How much does a 5-second AI video cost?', 'Combien coûte une vidéo IA de 5 secondes ?', '¿Cuánto cuesta generar un video de 5 segundos con IA?'),
      answer: t('For a 5-second video, the price depends on the model, resolution, audio and any reference footage. Set the duration to 5 seconds in MaxVideoAI and compare 720p with 1080p. You see the price before you generate.',
        'Pour 5 secondes de vidéo, le tarif dépend du modèle, de la résolution, du son et des éventuelles vidéos de référence. Dans MaxVideoAI, réglez la durée sur 5 secondes et comparez le prix en 720p et en 1080p avant de lancer la génération.',
        'El precio de un video de 5 segundos depende del modelo, la resolución, el audio y los videos de referencia. Selecciona una duración de 5 segundos en MaxVideoAI y compara el costo en 720p y 1080p antes de generar.'),
      href: '/ai-video-engines/happywan-vs-seedance-2-5', label: t('Compare prices with the same settings','Comparer à réglages identiques','Comparar precios con los mismos ajustes'),
    },
    {
      question: t('Can I make AI videos without a subscription?', 'Comment créer une vidéo IA sans abonnement ?', '¿Puedo crear videos con IA sin suscripción?'),
      answer: t('Yes. MaxVideoAI is a pay-as-you-go AI video generator. Add credits when you need them. If a generation fails for a technical reason, the credits are returned. Each new take you generate is billed separately.',
        'Sur MaxVideoAI, vous payez à l’usage, sans abonnement. Ajoutez des crédits quand vous en avez besoin. En cas d’échec technique, vous récupérez vos crédits. Si vous souhaitez une autre prise après un rendu réussi, elle est facturée séparément.',
        'Sí. Con MaxVideoAI pagas por uso y recargas créditos cuando los necesitas. Si la generación falla por un problema técnico, recuperas los créditos. Cada nueva toma que generes se cobra por separado.'),
      href: '/pay-as-you-go-ai-video-generator', label: t('How pay as you go works','Comprendre le paiement à l’usage','Cómo funciona el pago por uso'),
    },
    {
      question: t('Which AI video generator is best for my shot?', 'Quel générateur vidéo IA choisir pour mon plan ?', '¿Qué generador de video con IA me conviene?'),
      answer: t('For a continuous 40-second scene, try HappyWan, which supports up to 45 seconds. For a 4K shot, check Seedance 2.5. To guide both ends of a shot in 1080p, try MAGI-2. Check the input types, aspect ratios and length limits for your chosen mode.',
        'Pour un plan continu de 40 secondes, essayez HappyWan, qui accepte jusqu’à 45 secondes. Pour la 4K, regardez Seedance 2.5. Pour fixer la première et la dernière image en 1080p, essayez MAGI-2. Vérifiez les fichiers acceptés, le format et la durée du mode choisi.',
        'Para una toma de 40 segundos sin cortes, prueba HappyWan, que admite hasta 45 segundos. Para 4K, revisa Seedance 2.5. Si quieres definir el inicio y el final en 1080p, prueba MAGI-2. Revisa los archivos compatibles, la relación de aspecto y la duración de cada modo.'),
      href: '/ai-video-engines', label: t('Compare video models','Comparer les modèles vidéo','Comparar modelos de video'),
    },
    {
      question: t('How do I turn a photo into a video?', 'Comment animer une photo avec l’IA ?', '¿Cómo convierto una foto en video con IA?'),
      answer: t('Choose image-to-video and upload a photo you have permission to use. The photo becomes the first frame. Describe the motion, for example “The subject turns toward the window as the camera moves closer.” Some models also accept an end frame. With text-to-video, your prompt defines the opening shot.',
        'Pour animer une photo, choisissez le mode « Image en vidéo » et importez une photo que vous avez le droit d’utiliser. Elle devient la première image. Décrivez le mouvement, par exemple « Elle se tourne vers la fenêtre pendant que la caméra se rapproche. » Certains modèles acceptent aussi une image de fin. En mode « Texte en vidéo », le prompt définit le plan d’ouverture.',
        'Para convertir una foto en video con IA, elige el modo de imagen a video. Sube una foto que tengas permiso de usar. Será el primer fotograma. Describe el movimiento, por ejemplo “Ella mira hacia la ventana mientras la cámara se acerca”. Algunos modelos también aceptan una imagen final. En el modo de texto a video, el prompt define la primera toma.'),
      href: '/ai-video-engines/best-for/image-to-video', label: t('Find image-to-video models','Voir les modèles image en vidéo','Ver modelos de imagen a video'),
    },
    {
      question: t('How is reference-to-video different from image-to-video?', 'Quelle différence entre image de départ et image de référence ?', '¿Qué diferencia hay entre una imagen inicial y una referencia?'),
      answer: t('An initial image fixes the opening frame. A reference guides the look of a person, object or location in a new scene. In The Last Second, MAGI-2 uses a watch photo and a portrait to bring both into the same shot.',
        'L’image de départ devient la première image de la vidéo. Une référence guide l’apparence d’une personne, d’un objet ou d’un lieu dans une nouvelle scène. Dans The Last Second, MAGI-2 réunit une montre et un personnage à partir de deux photos.',
        'La imagen inicial fija el primer fotograma. Una referencia guía la apariencia de un personaje, objeto o lugar. En The Last Second, MAGI-2 usa una foto del reloj y un retrato para reunirlos en una escena nueva.'),
      href: '/ai-video-engines/best-for/reference-to-video', label: t('Find reference-to-video models','Choisir un modèle avec références','Elegir modelos con referencias'),
    },
    {
      question: t('Can I edit or extend a video I already have?', 'Puis-je modifier ou prolonger une vidéo existante ?', '¿Puedo editar o extender un video que ya tengo?'),
      answer: t('Yes. Upload your clip and choose a compatible model. Video-to-video editing can replace a character while keeping the camera moves. Extend adds footage after the last frame. Check the input length and audio options first.',
        'Oui. Importez votre clip et choisissez un modèle compatible. La retouche vidéo à vidéo permet de remplacer un personnage en gardant les mouvements de caméra. Le mode Prolonger crée la suite à partir de la dernière image. Vérifiez la durée acceptée et les options audio.',
        'Sí. Sube tu clip y elige un modelo compatible. Con la edición de video a video puedes cambiar un personaje y conservar los movimientos de cámara. Extender agrega una secuencia después del último fotograma. Revisa los límites de duración y las opciones de audio.'),
      href: '/models/happywan', label: t('See how HappyWan edits and extends video','Modifier et prolonger avec HappyWan','Editar y extender videos con HappyWan'),
    },
    {
      question: t('Can I make a video from my own audio?', 'Peut-on créer une vidéo à partir d’un fichier audio ?', '¿Puedo crear un video a partir de mi propio audio?'),
      answer: t('Yes. In audio-to-video mode, LTX 2.5 Pro accepts a 2–10 second recording and Fast accepts 2–20 seconds. Add a starting image or describe the scene in a prompt. To match a face to recorded speech, use lip sync. For new dialogue, choose a model with native audio.',
        'Oui. En mode audio en vidéo, LTX 2.5 Pro accepte un enregistrement de 2 à 10 secondes et la version Fast, de 2 à 20 secondes. Ajoutez une image de départ ou décrivez la scène. Pour faire parler un visage au rythme de votre voix, utilisez la synchronisation labiale. Pour créer de nouveaux dialogues, choisissez un modèle avec son natif.',
        'Sí. En el modo de audio a video, LTX 2.5 Pro admite grabaciones de 2 a 10 segundos y Fast, de 2 a 20 segundos. Agrega una imagen inicial o describe la escena en el prompt. Para sincronizar los labios con una voz grabada, usa la sincronización labial. Si quieres crear diálogos nuevos, elige un modelo con audio nativo.'),
      href: '/models/ltx-2-5-pro', label: t('Explore audio-to-video with LTX','Créer une vidéo à partir d’un son avec LTX','Crear video a partir de audio con LTX'),
    },
    {
      question: t('How do I make an AI video with a sample prompt?', 'Comment créer une vidéo IA à partir d’un exemple de prompt ?', '¿Cómo creo un video con IA a partir de un prompt de ejemplo?'),
      answer: t('Open a film in Examples to see its prompt and settings when available. Start with one change. Try the same scene with a locked camera, then a slow push in. Milo can help you rewrite the prompt in Studio.',
        'Ouvrez une vidéo de la galerie pour consulter son prompt et ses réglages lorsqu’ils sont disponibles. Essayez la même scène en plan fixe, puis avec un lent travelling avant. Dans Studio, Milo peut vous aider à reformuler votre prompt.',
        'Abre un video de la galería para ver el prompt y los ajustes disponibles. Cambia una sola cosa. Prueba la escena con cámara fija y después con un acercamiento lento. Milo puede ayudarte a adaptar el prompt en Studio.'),
      href: '/examples', label: t('Browse videos and prompts','Voir les vidéos et les prompts','Ver videos y prompts'),
    },
    {
      question: t('Can I generate AI videos in ChatGPT?', 'Comment générer une vidéo IA dans ChatGPT ?', '¿Cómo genero videos con IA en ChatGPT?'),
      answer: t('Install the MaxVideoAI plugin for ChatGPT, connect your account and send a prompt or photo in ChatGPT. Review the price before confirming. Generation uses your MaxVideoAI credits.',
        'Installez le plugin MaxVideoAI pour ChatGPT et connectez votre compte. Décrivez votre idée ou ajoutez une photo dans la conversation. Vous vérifiez le prix avant de confirmer la génération avec vos crédits MaxVideoAI.',
        'Instala el plugin de MaxVideoAI para ChatGPT y conecta tu cuenta. Escribe un prompt o adjunta una foto en el chat. Revisa el precio antes de confirmar. La generación usa tus créditos de MaxVideoAI.'),
      href: '/integrations/chatgpt', label: t('Set up the ChatGPT plugin','Installer le plugin ChatGPT','Configurar el plugin de ChatGPT'),
    },
    {
      question: t('What can I do with the MaxVideoAI MCP server?', 'À quoi sert le serveur MCP de MaxVideoAI ?', '¿Qué puedo hacer con el servidor MCP de MaxVideoAI?'),
      answer: t('The MaxVideoAI MCP server connects to assistants like Claude and Codex and to workflows in n8n. Check which models support your inputs, request a price and approve a generation using your MaxVideoAI account.',
        'Le serveur MCP de MaxVideoAI relie vos outils de création à Claude, Codex ou à une automatisation dans n8n. Vous pouvez vérifier les modèles compatibles avec vos fichiers, demander un tarif et valider une génération avec votre compte MaxVideoAI.',
        'El servidor MCP de MaxVideoAI conecta tus herramientas de creación con Claude, Codex o un flujo de trabajo en n8n. Consulta qué modelos admiten tus archivos, solicita una cotización y aprueba la generación con tu cuenta de MaxVideoAI.'),
      href: '/mcp', label: t('Connect an assistant with MCP','Connecter un assistant avec MCP','Conectar un asistente con MCP'),
    },
  ];
  return items;
}
