import type { CreatorMarketingDictionary, CreatorMarketingLabels } from './creator-copy-types';

export const esLabels: CreatorMarketingLabels = {
  home: 'Inicio', tools: 'Todas las herramientas', eyebrow: 'Herramientas para tu próxima creación',
  open: 'Abrir la herramienta', how: 'Cómo funciona',
  inputs: '01 / Sube', settings: '02 / Personaliza', result: '03 / Descarga',
  workflow: 'Crea en tres pasos.', limits: 'Para un mejor resultado.', faq: 'Respuestas a tus preguntas.',
  quoteTitle: 'Ve el precio. Tú decides.',
  quoteBody: 'Añade tus archivos y elige los ajustes. Verás el precio exacto antes de confirmar.',
  related: '¿Qué vas a crear después?',
  illustration: 'Dirección artística · imagen de presentación — no es un resultado de la herramienta',
  preview: 'Próximamente', demo: 'Explorar la vista previa',
  photo: 'Foto', video: 'Video', voice: 'Voz', character: 'Personaje', performance: 'Movimiento',
  source: 'Punto de partida', after: 'Dirección creativa',
  caption: 'Prueba con tus propias palabras', sample: 'Cada palabra, a tu ritmo.',
  style: 'Estilo de subtítulos', styles: ['Sencillo', 'Palabra resaltada', 'Alto contraste'],
  scene: 'Escenario', scenes: ['Estudio', 'En contexto', 'Luz'],
  compare: 'Comparar los dos escenarios', sequence: 'Movimiento que seguir',
  next: 'Dale forma a tu idea.', operation: 'Subtitula. Ponle voz. Cambia el escenario. Anima.',
};

export const esCopy: CreatorMarketingDictionary = {
  subtitles: {
    name: 'Subtítulos de video',
    title: 'Subtitula tu video. Cada palabra, a tu ritmo.',
    description: 'Añade subtítulos a tu video: corrige el texto, ajusta los tiempos y el estilo, y descarga un SRT, un VTT o un MP4 subtitulado.',
    intro: 'Sube tu video. Corrige las palabras, ajusta cuándo aparecen y elige su estilo. Exporta los subtítulos como texto o integrados en la imagen.',
    input: 'Un video con voz o un archivo de audio.',
    adjustment: 'El texto, los tiempos, el tamaño, el estilo y la posición.',
    output: 'Un archivo SRT o VTT, o tu video subtitulado en MP4.',
    steps: [
      'Sube tu video o audio y elige el idioma.',
      'Revisa los subtítulos, ajusta los tiempos y personaliza su apariencia.',
      'Descarga el texto en SRT o VTT, o exporta el video subtitulado.',
    ],
    limits: [
      'Añade nombres propios y términos especializados antes de transcribir para ayudar a reconocerlos. Revísalos antes de exportar.',
      'Con un archivo de audio puedes descargar subtítulos en SRT o VTT. El MP4 subtitulado necesita un video.',
    ],
    questions: [
      { question: '¿Puedo editar los subtítulos después de transcribir?', answer: 'Sí. Cambia el texto, los tiempos y el estilo sin volver a transcribir. Después de reescribir una frase, comprueba que siga el ritmo de la voz.' },
      { question: '¿Qué formato me conviene?', answer: 'SRT y VTT permiten añadir subtítulos en un reproductor o editor de video. El MP4 los integra directamente en la imagen; esta exportación está incluida con tu transcripción, sin costo adicional.' },
    ],
  },
  'lip-sync': {
    name: 'Lip Sync',
    title: 'Haz hablar a un retrato. O dale otra voz a un video.',
    description: 'Anima un retrato con tu voz o sincroniza los labios de un video con un nuevo audio. Elige el modo Foto o Video y añade tu grabación.',
    intro: 'Un rostro, una voz, un nuevo diálogo. Añade tu grabación a un retrato o a un video y sincroniza los labios con las palabras.',
    input: 'Un retrato o un video de un rostro, junto con una grabación de voz.',
    adjustment: 'El modo Foto o Video y el fragmento de audio que quieres usar.',
    output: 'Un video que habla con la voz que has elegido.',
    steps: [
      'Elige Foto para un retrato o Video para un rostro ya en movimiento.',
      'Añade tu grabación de voz y selecciona el fragmento que quieres hacer pronunciar.',
      'Confirma el precio y después mira y escucha el nuevo video.',
    ],
    limits: [
      'Elige un rostro bien visible y una grabación de voz clara. Revisa los labios y los rasgos en el video final.',
      'En modo Video, selecciona fragmentos de audio y video de igual duración. La herramienta no los repite ni acelera para hacerlos coincidir.',
    ],
    questions: [
      { question: '¿Cuánto puede durar la frase?', answer: 'Elige Toma corta para 2–15 segundos o Toma larga para llegar a 45 segundos. Añade un MP3 o WAV de hasta 15 MB. Para video, elige fragmentos de voz e imagen de la misma duración. Toma larga admite 24–60 fps. Revisa los labios en cada frase.' },
      { question: '¿Qué diferencia hay entre Foto y Video?', answer: 'Foto anima un retrato fijo para hacerlo hablar. Video adapta los labios de un rostro grabado a tu nuevo audio.' },
      { question: '¿Puedo usar una voz generada?', answer: 'Sí. Selecciona un audio de tu cuenta o sube tu grabación. Eliges la voz antes de empezar la creación.' },
    ],
  },
  'product-photo-editor': {
    name: 'Editor de fotos de producto',
    title: 'Tu producto. Otro escenario.',
    description: 'Cambia el escenario o la luz de tu foto de producto. Elige un fondo de estudio, una escena cotidiana o una iluminación diferente.',
    intro: 'Un fondo de estudio, una escena al aire libre, una luz más intensa. Parte de tu foto de producto y describe la imagen que quieres crear.',
    input: 'Tu foto de producto, con una imagen de ambiente opcional.',
    adjustment: 'El escenario, la luz, el formato y los detalles que quieres conservar.',
    output: 'Una nueva foto para comparar y descargar.',
    steps: [
      'Sube una foto donde se vean bien el producto y sus detalles.',
      'Elige el acabado y describe un cambio concreto, como una luz rasante sobre un bolso de piel.',
      'Compara la nueva imagen con tu foto y descárgala.',
    ],
    limits: [
      'Describe los detalles importantes: forma del frasco, color, material. Revisa los logotipos y el texto de la imagen final.',
      'Otra luz o perspectiva puede cambiar el aspecto del producto. Empieza con un cambio concreto para valorar mejor el resultado.',
    ],
    questions: [
      { question: '¿Qué acabado elijo para mi foto?', answer: 'Empieza con Equilibrado para probar una idea. Usa Detalles finos para las costuras o las texturas y Variación creativa para explorar un estilo distinto. Revisa la letra pequeña antes de publicar.' },
      { question: '¿El logotipo y la etiqueta quedan idénticos?', answer: 'La edición con IA puede cambiar pequeños detalles o texto. Indica qué quieres conservar y revisa las letras a tamaño completo antes de usar la imagen.' },
      { question: '¿Puedo animar la foto después?', answer: 'Sí. Guarda la imagen y selecciónala en una herramienta de video compatible. La creación del video tiene su propio precio, que confirmas por separado.' },
    ],
  },
  'product-video-editor': {
    name: 'Editor de videos de producto',
    title: 'Cambia el escenario. Parte del plano que ya tienes.',
    description: 'Retoca un plano de video de producto: elige un fragmento, describe otro escenario, luz o estilo visual y compara ambos videos.',
    intro: 'Tu producto ya está grabado. Selecciona un fragmento y pide un nuevo escenario, otra iluminación o un estilo visual diferente.',
    input: 'Un video de producto corto, con un único plano continuo.',
    adjustment: 'El fragmento, el ambiente y si quieres conservar o quitar el sonido.',
    output: 'Un nuevo video para comparar con tu plano original.',
    steps: [
      'Sube tu video y selecciona el fragmento que quieres retocar.',
      'Describe el cambio de escenario, luz o estilo.',
      'Compara los dos videos en paralelo y descarga el resultado.',
    ],
    limits: [
      'Utiliza un plano continuo. Los cortes, las manos que tapan el producto o el movimiento rápido pueden dificultar el retoque.',
      'Mira el resultado completo: el texto, la forma del producto y el movimiento de cámara pueden cambiar con el retoque.',
    ],
    questions: [
      { question: '¿Cuánto puede durar la toma?', answer: 'Retocar la toma mantiene el encuadre y la duración de un fragmento de 2 a 45 segundos a 24–60 fps y de hasta 100 MB. Para material a 16–23 fps, prueba Clip corto con un número entero de segundos entre 2 y 15.' },
      { question: '¿Puedo retocar un anuncio entero?', answer: 'La herramienta trabaja con un plano continuo. Para un anuncio con varios planos, retoca cada fragmento por separado y monta los videos en Studio.' },
      { question: '¿Puedo conservar el sonido de mi video?', answer: 'Sí. Elige conservar el audio original o silenciarlo. Escucha el resultado antes de añadirlo a tu montaje.' },
    ],
  },
  'motion-transfer': {
    name: 'Motion Transfer',
    title: 'Dale movimiento a tu personaje.',
    description: 'Anima una imagen de personaje a partir de un movimiento grabado. Elige tu personaje, un fragmento de video y el método de guía.',
    intro: 'Una pose, un paso de baile, un gesto. Combina la imagen de tu personaje con un video de movimiento para crear una nueva animación.',
    input: 'Una imagen de personaje y un video del movimiento que quieres seguir.',
    adjustment: 'El fragmento, el método, la orientación y el sonido.',
    output: 'Un video de tu personaje inspirado en el movimiento elegido.',
    steps: [
      'Elige una imagen donde se vean bien el personaje y su pose.',
      'Añade el video de movimiento y selecciona el fragmento que quieres seguir.',
      'Elige el método, confirma el precio y mira cómo se mueve tu personaje.',
    ],
    limits: [
      'Para Seguir los gestos, elige entre 2 y 45 segundos, a 24–60 fps y hasta 100 MB.',
      'Elige un video donde el cuerpo permanezca visible. Los gestos ocultos y los movimientos muy rápidos son más difíciles de seguir.',
      'Revisa el rostro, las manos y los objetos que sostiene. El aspecto del personaje y los gestos pueden variar en el video final.',
    ],
    questions: [
      { question: '¿Qué método elijo para guiar el movimiento?', answer: 'Seguir los gestos guía la postura y el ritmo. Inspiración en video da más libertad al personaje en un clip breve. Cuando está disponible, Control de movimiento se centra en los gestos del cuerpo. Revisa la cara y las manos.' },
      { question: '¿Qué ocurre si selecciono 7,5 segundos?', answer: 'Seguir los gestos genera 8 segundos y conserva 7,5. El precio tiene en cuenta la duración generada y el video de referencia. Solo se recortan los fotogramas generados de más.' },
      { question: '¿Puedo usar un personaje de Character Studio?', answer: 'Sí. Selecciona una imagen guardada en Medios. Si tienes una hoja con varias vistas, elige primero la imagen concreta que quieres animar.' },
    ],
  },
};
