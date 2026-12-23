import type { AppLocale } from '@/i18n/locales';

const copy = {
  en: {
    title: 'AI Storyboard Generator for Video | MaxVideoAI',
    description: 'Turn a script into 4, 6 or 8 storyboard frames. Set shot times, revise individual panels and send the board to a video generator with a timed prompt.',
    home: 'Home', tools: 'All tools', service: 'AI storyboard generator',
    intro: 'Turn a script into an AI storyboard with 4, 6 or 8 shots. Set the timing, redraw a single frame and send the sequence to video with a matching prompt.',
    create: 'Create a storyboard', tryScene: 'Try this scene',
    art: 'Illustrated example', previous: 'Previous shot', next: 'Next shot', shots: 'Explore the shots',
    player: { play: 'Play', pause: 'Pause', close: 'Close', shotLabel: 'Shot', enlarge: 'Enlarge this shot' },
    guide: 'How to make a storyboard for AI video',
    steps: [
      { title: 'Describe a scene', body: 'Write what changes from the first shot to the last. Add up to four images for the cast, props, setting or style. Ask Milo for a shot list and choose which suggestions to keep.' },
      { title: 'Time the cuts', body: 'Choose 4 shots for 6 seconds, 6 for 10 seconds or 8 for 15 seconds. Move a cut to give a reaction more time. Generate the board and select any frames you want to redraw.' },
      { title: 'Send the board and prompt', body: 'Each line of the video prompt pairs a time range with a frame and an action. Edit the text, choose a compatible video generator and review the price before rendering.' },
    ],
    faq: 'Storyboard questions', related: 'Related tools',
    questions: [
      ['What does the AI storyboard generator create?', 'Each board is one downloadable image. Choose a grid of equal frames or add shot notes under each frame. Check any generated lettering. The shot list and video prompt are available separately in the editor.'],
      ['Can I change just one storyboard frame?', 'Yes. Open Edit shots and select one or more frames. Write one instruction for the selection, give each shot a new action or ask Milo for suggestions. Check the changes you want to keep. MaxVideoAI replaces only the selected areas and keeps the original board in your history. For a new look across every frame, choose Edit whole board.'],
      ['How do I storyboard a longer video?', 'Choose Continue on a new board. The previous board fills one reference slot so the new scene can pick up from its last shot. A 10-second board followed by a 15-second board covers 25 seconds. Each has a separate prompt starting at zero. Generate the two clips separately and join them in an editor.'],
      ['Can I start with a face or a product?', 'Yes. Add photos you have permission to use and describe what should stay consistent. Check faces, labels and small details in the finished board.'],
      ['Which video generators accept the board?', 'Compatible Seedance, HappyWan, Wan and Kling options appear with the result. Kling 4.5 Preview takes the optional HD opening frame and the written shot list only. The video model may vary the timing and cuts.'],
      ['When do I pay?', 'Explore the example, write the shot list and copy a draft prompt before signing in. The editor shows the price of generating or editing a board. Sending a board to the video workspace opens a draft. Video generation is priced separately.'],
    ],
  },
  fr: {
    title: 'Générateur de storyboard IA pour la vidéo | MaxVideoAI',
    description: 'Découpez un scénario en 4, 6 ou 8 plans. Réglez les coupes, retouchez une case et envoyez la planche avec son prompt minuté au générateur vidéo.',
    home: 'Accueil', tools: 'Tous les outils', service: 'Générateur de storyboard IA',
    intro: 'Découpez un scénario en 4, 6 ou 8 plans avec l’IA. Réglez le rythme, retouchez une seule case et envoyez la planche avec son prompt vidéo minuté.',
    create: 'Créer un storyboard', tryScene: 'Essayer cette scène',
    art: 'Exemple illustré', previous: 'Plan précédent', next: 'Plan suivant', shots: 'Parcourir les plans',
    player: { play: 'Lire', pause: 'Pause', close: 'Fermer', shotLabel: 'Plan', enlarge: 'Agrandir ce plan' },
    guide: 'Comment créer un storyboard pour une vidéo IA',
    steps: [
      { title: 'Décrivez la scène', body: 'Indiquez ce qui change du premier au dernier plan. Ajoutez jusqu’à quatre références pour les visages, les accessoires, le décor ou le style. Demandez un découpage à Milo et retenez les plans qui vous conviennent.' },
      { title: 'Placez les coupes', body: 'Choisissez 4 plans pour 6 secondes, 6 pour 10 secondes ou 8 pour 15 secondes. Déplacez une coupe pour laisser respirer une réaction. Générez la planche et sélectionnez les cases à retoucher.' },
      { title: 'Envoyez la planche et le prompt', body: 'Chaque ligne du prompt associe un intervalle de temps à une case et à son action. Ajustez le texte, choisissez un générateur vidéo compatible et consultez le prix avant le rendu.' },
    ],
    faq: 'Questions sur le storyboard', related: 'Outils complémentaires',
    questions: [
      ['Quel fichier vais-je obtenir ?', 'Chaque planche est une image téléchargeable. Choisissez des cases de même taille, seules ou accompagnées de notes de réalisation. Relisez le texte généré. Le découpage et le prompt vidéo restent accessibles séparément dans l’éditeur.'],
      ['Puis-je modifier un seul plan ?', 'Oui. Sélectionnez une ou plusieurs cases. Donnez une consigne commune, détaillez chaque action ou demandez des idées à Milo. Cochez les changements à reprendre. MaxVideoAI ne remplace que les zones sélectionnées. La planche d’origine reste dans l’historique. Vous pouvez aussi retoucher toute la planche.'],
      ['Comment préparer une vidéo plus longue ?', 'Continuez sur une nouvelle planche. La précédente occupe un emplacement de référence pour reprendre au dernier plan. Une planche de 10 secondes suivie d’une autre de 15 secondes couvre 25 secondes. Chaque prompt repart de zéro. Générez les deux clips séparément puis assemblez-les au montage.'],
      ['Puis-je partir d’un visage ou d’un produit ?', 'Oui. Ajoutez les photos que vous avez le droit d’utiliser et décrivez les éléments à conserver. Vérifiez ensuite les visages, les inscriptions et les petits détails.'],
      ['Quels générateurs vidéo acceptent ma planche ?', 'Les options compatibles de Seedance, HappyWan, Wan et Kling sont proposées avec votre résultat. Kling 4.5 Preview reçoit uniquement l’image d’ouverture HD en option et le découpage écrit. Le rythme et les coupes peuvent varier.'],
      ['Quand est-ce que je paie ?', 'Vous pouvez explorer l’exemple, préparer le découpage et copier un premier prompt avant de vous connecter. L’éditeur indique le prix de la création ou de la retouche. Le transfert ouvre un brouillon vidéo. La génération vidéo est facturée séparément.'],
    ],
  },
  es: {
    title: 'Generador de storyboard con IA para video | MaxVideoAI',
    description: 'Convierte un guion en 4, 6 u 8 planos. Ajusta los cortes, retoca viñetas y envía el storyboard al generador de video con un prompt que indica los tiempos.',
    home: 'Inicio', tools: 'Todas las herramientas', service: 'Generador de storyboard con IA',
    intro: 'Convierte un guion en un storyboard con IA de 4, 6 u 8 planos. Ajusta los tiempos, retoca una sola viñeta y envía la secuencia con su prompt de video.',
    create: 'Crear un storyboard', tryScene: 'Probar esta escena',
    art: 'Ejemplo ilustrado', previous: 'Plano anterior', next: 'Plano siguiente', shots: 'Explorar los planos',
    player: { play: 'Ver', pause: 'Pausa', close: 'Cerrar', shotLabel: 'Plano', enlarge: 'Ampliar este plano' },
    guide: 'Cómo crear un storyboard para video con IA',
    steps: [
      { title: 'Describe la escena', body: 'Explica qué cambia del primer plano al último. Añade hasta cuatro referencias para personajes, objetos, entorno o estilo. Pide una lista de planos a Milo y elige qué sugerencias conservar.' },
      { title: 'Ajusta los cortes', body: 'Elige 4 planos para 6 segundos, 6 para 10 segundos u 8 para 15 segundos. Mueve un corte para alargar una reacción. Genera el storyboard y selecciona las viñetas que quieras retocar.' },
      { title: 'Envía el storyboard y el prompt', body: 'Cada línea del prompt asocia un intervalo de tiempo con una viñeta y su acción. Ajusta el texto, elige un generador de video compatible y revisa el precio antes de generar.' },
    ],
    faq: 'Preguntas sobre el storyboard', related: 'Herramientas relacionadas',
    questions: [
      ['¿Qué archivo obtengo?', 'Cada storyboard es una imagen descargable. Elige viñetas del mismo tamaño con o sin notas de dirección. Revisa los textos generados. La lista de planos y el prompt de video están disponibles por separado en el editor.'],
      ['¿Puedo cambiar un solo plano?', 'Sí. Elige una o varias viñetas. Escribe una instrucción común, describe una acción por plano o pide sugerencias a Milo. Marca las propuestas que quieras usar. MaxVideoAI solo sustituye las zonas seleccionadas y conserva el original en el historial. También puedes editar el storyboard completo.'],
      ['¿Cómo preparo un video más largo?', 'Continúa en un nuevo storyboard. El anterior ocupa un espacio de referencia para retomar la acción desde el último plano. Dos secuencias de 10 y 15 segundos suman 25 segundos. Cada prompt empieza en cero. Genera los dos clips por separado y únelos en un editor.'],
      ['¿Puedo partir de una cara o de un producto?', 'Sí. Añade fotos que tengas permiso para usar y describe qué debe mantenerse. Revisa las caras, las etiquetas y los detalles en el resultado.'],
      ['¿Qué generadores de video admiten mi storyboard?', 'El resultado muestra opciones compatibles de Seedance, HappyWan, Wan y Kling. Kling 4.5 Preview solo recibe el fotograma inicial HD opcional y la lista de planos escrita. El ritmo y los cortes pueden variar.'],
      ['¿Cuándo se cobra?', 'Explora el ejemplo, escribe la lista de planos y copia el prompt antes de iniciar sesión. El editor indica el precio de crear o editar la imagen. El envío abre un borrador de video. La generación de video se cobra por separado.'],
    ],
  },
} as const;

export const storyboardGuide = (locale: AppLocale) => copy[locale];
