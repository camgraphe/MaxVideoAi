import { getEvergreenExampleFamilyCopy } from './family-overview';
import type { CanonicalExampleModelSlug, LocalizedModelDescriptor } from '@/lib/examples/modelLandingTypes';

function seedanceFaq(starter = {
  question: '¿Con qué modelo Seedance debería empezar para ejemplos y pruebas de prompt?',
  answer:
    'Elige Seedance 2.5 para el modo Draft y las referencias mixtas. Seedance 2.0 también ofrece 4K. Usa Fast para probar variantes y Mini para trabajar en serie.',
}) {
  return [
    {
      question: '¿Todos los ejemplos de Seedance de esta página se generaron con Seedance 2.5?',
      answer:
        'No. La galería conserva las etiquetas exactas de los renders Seedance 2.5, Seedance 2.0, Fast, Mini y los antiguos renders 1.5 Pro para comparar el modelo utilizado. Las nuevas generaciones 1.5 están cerradas.',
    },
    starter,
    {
      question: '¿Qué ajustes afectan más al precio de un video Seedance?',
      answer:
        'La duración, el audio generado y el uso de un video fuente son los factores que más influyen en el precio. Mantén estos ajustes alineados al comparar rutas.',
    },
  ];
}

export const ES_SEEDANCE_26 = {
  standard: 'Seedance 2.6 ofrece 720p, 1080p y 4K.',
  flash: 'Seedance 2.6 Flash ofrece 720p y 1080p.',
  promptPatterns: 'Una boxeadora entra entre aplausos. En lugar de la campana suena una pelota de ping-pong. Saca su abuela. Oculta la red hasta el primer bote.',
  strengthsLimits: 'Con la gama 2.6 puedes crear un plano de 4 a 30 segundos en 16:9 o 9:16, con o sin sonido. Parte de un texto, anima una imagen o fija también el último fotograma. Combina referencias visuales y sonoras, edita un plano o prolóngalo. El modo borrador y la resolución 480p no están disponibles.',
  flash25Summary: 'Seedance 2.5 Flash ofrece 480p y 720p. La versión estándar de 2.5 también admite el modo borrador.',
  flash25Limits: 'Seedance 2.5 Flash admite hasta 10 imágenes, 5 videos y 5 referencias de audio, incluso audio solo. Permite exportar en MP4 o MOV.',
  faq: seedanceFaq({
    question: '¿Cómo probar el tiempo de reacción con la gama 2.6?',
    answer: 'Repite el mismo prompt con 14 segundos en 16:9 y 1080p con sonido. Compara el primer bote, el golpe de la abuela y la mirada de la boxeadora.',
  }),
};

export const ES_SEEDANCE_FLASH_ADDITION = {
  summary: 'Seedance 2.5 Flash crea videos de 4 a 30 segundos en 480p o 720p. Para usar 1080p o pasar del borrador al video final con Draft, elige la versión estándar de 2.5.',
  promptPatterns: 'Con Flash, define la función de cada imagen, video o audio de referencia. Describe las acciones en orden, luego el movimiento de cámara y el sonido. Si editas o extiendes un video, indica cuál es el original.',
  strengthsLimits: 'Flash acepta hasta 10 imágenes, 5 videos y 5 referencias de audio, incluso si solo usas audio. Puedes exportar en MP4 o MOV. Para 1080p o para pasar del borrador al video final con Draft, usa la versión estándar de 2.5. Para 4K, elige la versión 2.0. Compara los videos completos y sus cotizaciones.',
  faq: [{ question: '¿Cómo comparar los ejemplos Seedance 2.5 Flash y estándar?', answer: 'Conserva juntos el modelo, prompt y ajustes de cada clip. Flash produce escenas de 4 a 30 segundos a 480p o 720p; estándar 2.5 también ofrece 1080p y Draft nativo a resultado final. Los límites de referencias difieren. Consulta la comparativa estándar frente a Flash y un presupuesto nuevo antes de recrear una escena.' }],
} satisfies Pick<LocalizedModelDescriptor, 'summary' | 'promptPatterns' | 'strengthsLimits' | 'faq'>;

// Se aplica tras validar la publicación y los medios de la familia Kling.
export const ES_KLING_V4_ADDITION = {
  summary: 'Kling 4.0 genera escenas de 3 a 30 segundos en 720p, 1080p o 4K SDR. Define la duración de cada plano, incorpora referencias visuales o edita un video existente.',
  promptPatterns: 'En Kling 4.0, elige un solo prompt o describe cada plano con su duración. Define el papel de cada referencia y dirige diálogos, ambiente y efectos en el prompt. El plan de varios planos no se aplica a la edición de video.',
  strengthsLimits: 'Kling 4.0 genera sonido en cada escena. Revisa el papel de cada referencia y la continuidad entre planos antes de reutilizar los ajustes.',
  faq: [{ question: '¿Cómo comparo Kling 4.0 con ejemplos de versiones anteriores?', answer: 'Identifica el modelo, el prompt y los ajustes originales de cada video. Con Kling 4.0, usa la misma duración y elige 720p, 1080p o 4K SDR. Revisa el precio actual con los mismos ajustes antes de generar.' }],
} satisfies Pick<LocalizedModelDescriptor, 'summary' | 'promptPatterns' | 'strengthsLimits' | 'faq'>;

export const ES_KLING_V45_ADDITION = {
  summary: 'Kling 4.5 Preview genera videos de 3 a 45 segundos con sonido a partir de texto o de una imagen inicial. Prueba el ritmo en modo Draft a 480p y finaliza la toma que elijas en 1080p.',
  promptPatterns: 'Con Kling 4.5 Preview, describe la acción, los cortes y el sonido en un solo prompt. Prueba con «Una repartidora en bicicleta derrapa bajo una cortina metálica que se cierra. Al oír el golpe, cambia a un plano de su hermano atrapando el paquete». Escucha el golpe al comparar las tomas.',
  strengthsLimits: 'Kling 4.5 Preview admite una imagen inicial y otra final. La primera define el formato. La versión final incluye todos los planos de la toma. Para cambiar la acción o el ritmo, genera otra toma.',
  pricingNotes: 'Un video público en 480p muestra el resultado de Kling 4.5 Preview. Solo puedes finalizar en 1080p un borrador de tu cuenta que siga disponible. Revísalo de inmediato y confirma la segunda cotización antes de la hora límite de la toma. Generar directamente en 1080p evita el costo del borrador.',
  faq: [{ question: '¿Puedo finalizar un solo plano de un borrador de 45 segundos de Kling 4.5 Preview?', answer: 'La versión final abarca los 45 segundos. Si quieres elegir una toma distinta para cada plano, genera los planos por separado. Revisa la hora límite del borrador que elegiste, confirma el precio de la versión en 1080p y revisa el resultado. Algunos detalles pueden variar.' }],
} satisfies Pick<LocalizedModelDescriptor, 'summary' | 'promptPatterns' | 'strengthsLimits' | 'pricingNotes' | 'faq'>;

export const ES_KLING_V4_FLASH_ADDITION = {
  summary: "Kling 4.0 Flash añade escenas de 3 a 20 segundos a 720p desde texto, una imagen inicial o referencias visuales. Su galería presenta secuencias nativas de varios planos con diálogos.",
  promptPatterns: "Con Flash, describe cada plano y cada corte en un único prompt, con una acción clara y un desenlace. Dirige el diálogo y el ambiente en ese mismo prompt; no hay campos estructurados de duración por plano.",
  strengthsLimits: "En MaxVideoAI, Flash genera a 720p con audio nativo. Este flujo no ofrece Modify, Extend, imagen final ni interruptor de audio. Las referencias de video guían la creación; no constituyen un modo de edición de video.",
  faq: [{ question: "¿En qué se diferencian Kling 4.0 y Flash?", answer: "Flash genera clips de 3 a 20 segundos a 720p desde texto, una imagen inicial o referencias, con cortes descritos en el prompt. Kling 4.0 también ofrece 1080p, hasta 30 segundos, imagen final opcional, prompts estructurados con duración por plano y un modo independiente de edición de video. Conserva el modelo y los ajustes originales de cada ejemplo y comprueba una nueva cotización antes de generar." }],
} satisfies Pick<LocalizedModelDescriptor, 'summary' | 'promptPatterns' | 'strengthsLimits' | 'faq'>;

export const ES_MODEL_DATA: Partial<Record<CanonicalExampleModelSlug, LocalizedModelDescriptor>> = {
  sora: {
    metaTitle: "Ejemplos históricos de Sora | MaxVideoAI",
    metaDescription: "Estos videos se crearon con Sora. Las nuevas generaciones con Sora están cerradas. Explora Seedance 2.5, MiniMax H3 y Wan 3 para tu próximo video.",
    heroTitle: "Ejemplos históricos de Sora",
    subtitle: "Sora 2 y Sora 2 Pro ya están archivados. Puedes ver estos videos y leer los prompts públicos, aunque ya no se pueden crear videos nuevos con Sora.",
    guideTitle: "Explora el archivo de Sora",
    intro: "Abre un video para ver con qué versión de Sora se creó. Si el prompt y los ajustes originales son públicos, compáralos con el movimiento que ves en pantalla.",
    sectionTitles: ["Cómo leer un prompt de Sora", "Alternativas a Sora 2", "Cuánto cuesta crear otra versión"],
    promptPatterns: "Mira la toma dos veces. Primero sigue al sujeto y luego fíjate en la cámara. En un prompt como “Una ciclista gira a la izquierda. La cámara la sigue de perfil”, el giro describe la trayectoria de la ciclista y la segunda frase indica desde dónde la vemos.",
    strengthsLimits: "Considera Seedance 2.5 para una toma larga con varias referencias y MiniMax H3 para una escena con audio nativo. Si quieres editar o extender un video, revisa qué modos ofrece Wan 3.",
    pricingNotes: "Sora 2 y Sora 2 Pro ya no tienen una tarifa de generación vigente. Elige un modelo disponible y, si es posible, usa la misma duración y resolución del video original. Revisa la cotización antes de crear el nuevo video.",
    faq: [
      {
        question: "¿Se puede seguir generando con Sora?",
        answer: "No. OpenAI anunció el cierre de la API para el 24 de septiembre de 2026. Los videos que creaste en MaxVideoAI siguen en tu biblioteca, donde puedes ver y descargar los archivos disponibles.",
      },
      {
        question: "Archivo de Sora y alternativas",
        answer: "Para adaptar un prompt de Sora a Seedance 2.5, MiniMax H3 o Wan 3, conserva la acción y el encuadre que te gustan. Ajusta las instrucciones de cámara al modelo que elijas. Cada modelo puede interpretar el mismo texto de forma distinta.",
      },
    ],
  },
  veo: {
    metaTitle: "Ejemplos de Veo 3.1, prompts y ajustes de video | MaxVideoAI",
    metaDescription: "Mira ejemplos de Veo 3.1 con prompts, ajustes y precios actuales estimados. Explora cómo crear videos a partir de texto o imágenes y adapta un ejemplo.",
    heroTitle: "Ejemplos de Veo 3.1, prompts y ajustes de video",
    subtitle: "Ejemplos de Veo 3.1 y Gemini Omni Flash 1.1: prompts, fuentes y ajustes para revisar.",
    intro: "Compara ejemplos de video de Google: Veo 3.1, Fast y Lite junto a Gemini Omni Flash 1.1. Abre un resultado para revisar su prompt y ajustes y adaptarlo en tu espacio de trabajo.",
    summary: "Veo y Gemini Omni son modelos distintos de Google reunidos en esta galería. Toma como referencia el nombre indicado en cada ejemplo. Las fichas y comparativas ayudan a elegir el flujo adecuado; revisa después el precio actual antes de generar.",
    promptPatterns: "Describe primero el sujeto, la acción y el movimiento de cámara. Con una imagen inicial, indica qué cambia y qué se conserva. Mantén la misma idea al comparar modelos y cambia una sola instrucción cada vez.",
    strengthsLimits: "Compara movimiento, encuadre y continuidad del sujeto en todo el clip. Veo y Omni no comparten todas las entradas ni opciones de edición: comprueba el modelo y el modo antes de añadir imágenes, referencias o un video fuente. Un ejemplo logrado no garantiza el mismo resultado con otro prompt.",
    pricingNotes: "La ficha del ejemplo muestra el precio actual estimado del render. Tu siguiente generación utiliza el precio actual según el modelo, las fuentes, la duración y la resolución. Reutiliza los ajustes disponibles, añade tus propias fuentes cuando sea necesario y revisa el precio antes de enviar.",
    faq: [
      {
        question: "¿Por qué hay ejemplos de Gemini Omni en esta galería de Veo?",
        answer: "Esta galería reúne ejemplos de video de Google, incluidos Veo y Gemini Omni. Siguen siendo modelos distintos: consulta el nombre del ejemplo y la comparativa Omni frente a Veo para elegir el flujo adecuado.",
      },
      {
        question: "¿Cómo recreo un ejemplo de Veo u Omni?",
        answer: "Abre su ficha para revisar el prompt, los ajustes y el precio actual estimado y utiliza la acción de recrear. Comprueba el modelo seleccionado, añade los medios fuente necesarios y revisa el nuevo precio en el espacio de trabajo antes de generar.",
      },
      {
        question: "¿Cómo comparo Veo 3.1, Fast, Lite y Omni?",
        answer: "Mantén el mismo sujeto y objetivo creativo y compara el resultado completo y el precio actual. Especifica el modo de entrada: los controles de referencia y edición varían según el modelo, por lo que no todos los ajustes se transfieren sin cambios.",
      },
    ],
  },
  luma: {
    heroTitle: 'Ejemplos de video Luma Ray 3.2',
    metaTitle: 'Ejemplos de Luma Ray 3.2 Modify y Reframe | MaxVideoAI',
    metaDescription: "Mira ejemplos de video Luma Ray 3.2 Modify y Reframe, con prompts y ajustes. Edita tu propio video y consulta el precio antes de generar.",
    subtitle: "Cambia una escena con Modify o adapta su encuadre con Reframe: ejemplos de video Luma Ray 3.2.",
    intro: "Explora ejemplos de Luma Ray 3.2 Modify y Reframe. Abre un video para ver el prompt y los ajustes utilizados. Los ejemplos de Ray 2 y Ray 2 Flash conservan el nombre del modelo que los generó.",
    promptPatterns: "Para Modify, indica qué quieres conservar del video original y después qué quieres cambiar. Para Reframe, señala qué sujeto debe seguir visible y cómo completar el nuevo encuadre. Las imágenes guía y los fotogramas clave dependen del modo elegido.",
    strengthsLimits: "Evalúa cuánto se conserva del video original, si se cumple el cambio solicitado y si el sujeto se mantiene consistente. Ray 3.2 no genera audio en MaxVideoAI. Las fuentes y los ajustes admitidos difieren de Ray 2 y Ray 2 Flash: revisa el modelo de cada ejemplo. Extend de Ray 3.2 añade cinco segundos nuevos hacia delante o atrás solo desde una generación Luma directa elegible de tu cuenta. Importaciones y copias públicas no aportan esa procedencia. Fotogramas de creación e imágenes guía Modify siguen separados y no se añaden a Extend; no se promete montaje automático con el original.",
    pricingNotes: "La ficha muestra el precio actual estimado del ejemplo. Tu nuevo video tiene una cotización según el modo y los ajustes elegidos. Revisa el precio antes de generar y empieza con una prueba corta antes de editar un video más largo.",
    faq: [
      {
        question: "¿Cómo reutilizo una edición de video Luma?",
        answer: "Abre el ejemplo para consultar su prompt y sus ajustes, y adapta las instrucciones a tu propio video. Los archivos fuente privados no están incluidos y una nueva generación puede producir un resultado diferente.",
      },
      {
        question: "¿Ray 3.2 genera audio?",
        answer: "No. Los ejemplos de Ray 3.2 son videos sin sonido. Agrega voz, música o efectos de sonido por separado.",
      },
      {
        question: "¿Me conviene usar Modify o Reframe?",
        answer: "Usa Modify para cambiar el contenido visual de un video original. Usa Reframe para adaptar su encuadre. Consulta la ficha del modelo para ver las fuentes y los ajustes admitidos en cada modo.",
      },
    ],
  },
  wan: {
    ...getEvergreenExampleFamilyCopy('es', 'Wan'),
    sectionTitles: ['Escribir un prompt de video Wan', 'Evaluar los resultados de Wan 3 y Prime', 'Precio actual estimado y presupuesto Wan actual'],
    promptPatterns: "Describe un sujeto, una acción principal y un movimiento de cámara. Si la toma tiene varias etapas, indica su orden y mantén una secuencia fácil de seguir. Cambia una sola instrucción a la vez durante las pruebas.",
    strengthsLimits: "Revisa todo el video para detectar cambios en el sujeto, cortes inesperados o movimientos que no siguen el prompt. Las fuentes, duraciones y opciones de salida varían según el modelo Wan y el modo elegido.",
    pricingNotes: "La ficha del ejemplo muestra su precio actual estimado. El modelo, la duración y los demás ajustes determinan una nueva cotización en el estudio. Revisa el precio antes de generar y empieza con una prueba corta para evaluar el resultado.",
    faq: [
      {
        question: "¿Puedo partir de un ejemplo Wan para crear mi video?",
        answer: "Sí. Consulta su prompt y sus ajustes, y adáptalos en el estudio. Agrega tus propios archivos cuando el modo lo requiera. Reutilizar un prompt no garantiza un resultado idéntico.",
      },
      {
        question: "¿Puedo adaptar un ejemplo Wan al formato vertical?",
        answer: "Comprueba que el modelo y el modo elegidos admitan el formato que necesitas. Ajusta el encuadre para mantener visibles al sujeto y la acción, y revisa el resultado de una prueba.",
      },
      {
        question: "¿Cambiar la duración modifica el precio de Wan?",
        answer: "La duración es uno de los ajustes que pueden cambiar la cotización. Elige el modelo y las opciones que necesitas, y consulta el precio antes de generar.",
      },
    ],
  },
  magi: {
    "heroTitle": "Ejemplos de video y prompts de MAGI-2",
    "metaTitle": "Ejemplos de video y prompts de MAGI-2",
    "metaDescription": "Mira videos de MAGI-2 con sus prompts y ajustes. Compara una persecución antes y después de la edición y consulta las imágenes de referencia.",
    "heroLink": {
      "label": "Ver la ficha de MAGI-2",
      "href": "/es/modelos/magi-2"
    },
    "subtitle": "Una despedida junto al mar, una carrera contrarreloj en el desierto y una mantis religiosa al volante. Abre un video para consultar su prompt y sus ajustes.",
    "intro": "En Santa Cruz, escucha la pausa entre las dos frases. En La serre, sigue la puerta amarilla hasta que se detenga. Ambos prompts dejan tiempo para un último gesto.",
    "promptPatterns": "Para adaptar La serre, fija la cámara y describe un único movimiento. La jardinera desliza la puerta hacia la izquierda, la suelta y se queda a la derecha. Mantén el encuadre final durante el último segundo.",
    "strengthsLimits": "The Last Second utiliza una imagen para el reloj y otra para la conductora. Fíjate en la esfera y el vestuario en cada corte. Para fijar el encuadre final, aporta el primer y el último fotograma.",
    "pricingNotes": "Si la ficha muestra una estimación, corresponde a un video nuevo de la misma duración. MAGI-2 genera de 4 a 30 segundos en 1080p. El sonido es opcional y no cambia el precio. Revisa el presupuesto en la app antes de generar.",
    "coverAlt": "Un funicular de papel se acerca a una estación en un acantilado en miniatura",
    "faq": [
      {
        "question": "¿Qué video parte solo de texto?",
        "answer": "Santa Cruz dedica 21 segundos a la llegada de Riley, el regalo de Ray y su último abrazo. El prompt indica dónde quedan la bolsa, el teléfono y el estuche en cada corte."
      },
      {
        "question": "¿Cómo comparo las dos versiones de La boutonnière?",
        "answer": "Mira primero el original con el conductor humano. En el montaje de Vesper, una mantis religiosa ocupa su lugar. El plano del mercado de flores se corrigió en posproducción."
      },
      {
        "question": "¿Puedo reutilizar los ajustes de un video?",
        "answer": "Abre el video, consulta las fuentes y usa el prompt en la app. Comprueba los archivos adjuntos y la duración antes de solicitar el presupuesto. Cada generación puede variar."
      }
    ],
    "sectionTitles": [
      "Marcar el ritmo del plano",
      "Elegir las referencias",
      "Calcular el precio del video"
    ]
  },
  happywan: {
    metaTitle: 'Ejemplos de video y prompts de HappyWan y HappyWan Prime',
    metaDescription: 'Explora los ejemplos de HappyWan y HappyWan Prime. Abre un video para consultar el modelo, su prompt, ajustes y precio estimado actual.',
    heroTitle: 'Ejemplos de video y prompts de HappyWan y HappyWan Prime',
    subtitle: 'Una galería compartida por las dos variantes de HappyWan de Alibaba, con prompts y ajustes en la ficha de cada video.',
    intro: 'Cada ejemplo publicado identifica la variante que lo generó. Mira el clip completo y comprueba qué pide el prompt para el inicio, la acción y el final. Consulta las páginas de modelo para conocer los controles de tu propia escena.',
    sectionTitles: ['Guiones para escenas largas', 'Cuándo crear, modificar o extender', 'Comparar los precios actuales'],
    promptPatterns: 'Da al clip largo una apertura, una acción principal y un momento final. Si usas referencias, indica en el prompt la función de cada imagen, clip de video o pista de audio.',
    strengthsLimits: 'Crear genera un clip a partir de texto, fotogramas o referencias. Modificar retoca un video de origen. Extender genera la continuación como segmento aparte. HappyWan y Prime comparten estos modos y admiten clips nuevos de 2 a 45 segundos.',
    pricingNotes: 'Abre la ficha del video para ver el prompt, los ajustes utilizados y el precio estimado actual. Para recrearlo, elige una variante, añade tus referencias cuando hagan falta y revisa el presupuesto del espacio de trabajo.',
    faq: [
      { question: '¿La galería incluye ambas variantes de HappyWan?', answer: 'HappyWan y HappyWan Prime comparten la galería. Cada clip publicado conserva la etiqueta del modelo y sus propios ajustes.' },
      { question: '¿Puedo adaptar un ejemplo de HappyWan?', answer: 'Abre la ficha del video para ver su prompt y sus ajustes y recrea el proyecto en tu espacio de trabajo. Añade tu propio clip o tus referencias si el modo lo requiere.' },
      { question: '¿Cómo comparo el precio de HappyWan y Prime?', answer: 'Selecciona cada variante con el mismo modo, resolución, duración y referencias. Compara los presupuestos del espacio de trabajo antes de generar.' },
    ],
  },
  'happy-horse': {
    heroTitle: 'Ejemplos de video Happy Horse 1.1 y 1.0',
    subtitle: 'Mira videos Happy Horse 1.1 y 1.0 y abre cada uno para ver su prompt, ajustes y precio actual estimado.',
    intro: 'Compara los ejemplos Happy Horse 1.1 y 1.0 viendo el clip completo. Cada video conserva la etiqueta de su modelo original. Ábrelo para revisar el prompt, la duración y los ajustes, y consulta el presupuesto actual antes de crear el tuyo.',
    promptPatterns: 'Describe el sujeto, una acción visible y la dirección de cámara. Si partes de una imagen, indica qué debe moverse sin perder la composición original.',
    strengthsLimits: 'Revisa la estabilidad del sujeto, el movimiento y el encuadre hasta el final. Un ejemplo no garantiza el mismo resultado ni controles idénticos en las versiones 1.1 y 1.0.',
    pricingNotes: 'La ficha muestra el precio actual estimado del ejemplo. El estudio calcula un presupuesto nuevo según el modelo, la duración y los ajustes elegidos.',
    faq: [
      { question: '¿Todos los videos usan Happy Horse 1.1?', answer: 'No. La galería también contiene resultados Happy Horse 1.0. Revisa el modelo indicado en cada video.' },
      { question: '¿Puedo partir de un ejemplo Happy Horse?', answer: 'Abre su ficha para ver el prompt y los ajustes, y adáptalos en el estudio. Agrega tus propios archivos si hacen falta y revisa el nuevo presupuesto.' },
      { question: '¿El mismo prompt creará el mismo video?', answer: 'No. El ejemplo sirve como punto de partida. Revisa el nuevo clip completo, incluidos el movimiento y el final.' },
    ],
  },
  kling: {
    ...getEvergreenExampleFamilyCopy('es', 'Kling'),
    summary: "Kling 3.0 Omni Pro y Standard admiten imágenes de referencia, storyboards y edición de un video original. Kling 3 Pro y Standard animan una imagen inicial. Kling 3.0 Omni 4K ofrece video en 4K nativo guiado por referencias.",
    promptPatterns: "Decide si una imagen debe guiar el video como referencia o aparecer como primer fotograma. Usa @Image1 y @Video1 para identificar las fuentes en los modos Omni compatibles. Para imagen a video con Kling 3, describe el movimiento desde la imagen inicial.",
    strengthsLimits: "Kling 3.0 Omni usa referencias para guiar la identidad, el estilo, el storyboard o la edición de video. Una referencia no necesariamente será el primer fotograma. Kling 3 en imagen a video anima la imagen que subes. Revisa el modelo y el modo antes de reutilizar las fuentes. Kling Omni Standard, Pro y 4K distinguen Reference, que guía un clip nuevo con duración solicitada, de Edit, que hereda duración y encuadre del origen. No ofrecen Extend. Estas operaciones Omni no se transfieren a Kling 3 ni a versiones anteriores; Kling 2.5 Turbo y 2.6 Pro aceptan una imagen final opcional en imagen a video.",
    pricingNotes: "Compara duraciones, formatos, opciones de audio y resoluciones equivalentes en los modos disponibles. La ficha muestra una estimación actual para los ajustes indicados; el estudio muestra la cotización actual para el modelo y los ajustes elegidos. Revísala antes de generar.",
    faq: [
      {
        question: '¿Cuánto pueden durar los videos de Kling AI?',
        answer:
          'Kling 3.0 Omni Standard y Pro admiten renders 1080p guiados por referencias de hasta 15 segundos, con V2V desde video fuente en Standard y Pro. La ruta O3 4K es para entregas 4K nativas guiadas por referencias, mientras Kling 3 sigue siendo la ruta imagen a video con fotograma inicial.',
      },
      {
        question: '¿Cuánto tarda Kling AI en generar un video?',
        answer: "El tiempo de generación depende del modelo, la duración, las fuentes, el audio, la resolución y la demanda del momento. No hay un tiempo fijo para todos los videos. Una prueba corta te ayuda a evaluar el resultado y la espera con tus ajustes.",
      },
      {
        question: '¿Qué modelo de Kling AI debería usar para prompts y ejemplos?',
        answer:
          'Usa Kling 3.0 Omni Standard o Pro cuando referencias, storyboard o @Video1 deben guiar el render sin convertirse en la apertura del clip. Usa Kling 3 Standard o Pro cuando la imagen subida debe ser el fotograma inicial visible.',
      },
      {
        question: '¿Cómo debería usar Kling AI para pruebas de prompt en imagen a video?',
        answer:
          'Para O3, asigna un rol claro a cada referencia con @Image1, @Image2 o @Video1. Para Kling 3, parte de una imagen fuente clara, una instrucción de movimiento y un objetivo de cámara, porque la imagen debe abrir el clip.',
      },
      {
        question: '¿Cómo debería adaptar prompts de Kling AI entre Kling 3 Pro y Kling 3 Standard?',
        answer: "Mantén el mismo sujeto, acción, dirección de cámara y ajustes equivalentes al comparar Kling 3 Pro y Standard. Revisa los videos completos y las cotizaciones actuales. Ambos animan la imagen inicial; Omni es una opción distinta para trabajar con referencias.",
      },
    ],
  },
  seedance: {
    ...getEvergreenExampleFamilyCopy('es', 'Seedance'),
    summary: "Seedance 2.5 permite crear videos de 4 a 30 segundos hasta 4K, con audio generado, referencias, edición y extensión. Seedance 2.0 sigue disponible en 4K. Usa Fast para probar variantes y Mini para producir una serie a menor costo. Aún puedes ver los ejemplos de 1.5 Pro, aunque ya no se pueden crear videos con esa versión.",
    promptPatterns:
      'Para Seedance 2.5, define una acción principal, la dirección de cámara y el papel de cada referencia antes de añadir detalles de escena. Mantén la misma estructura de prompt al comparar 2.5 con Seedance 2.0, Fast o Mini.',
    strengthsLimits:
      'Seedance 2.5 admite referencias mixtas, edición y extensión. Según el modo, elige 480p, 720p, 1080p o 4K. Usa el modo Draft para comprobar el ritmo antes del render final.',
    pricingNotes: "La duración, el audio y los archivos que uses pueden cambiar el precio. Consulta el precio actual estimado en la ficha cuando esté disponible. Después, revisa la cotización para tus ajustes en el estudio.",
    faq: seedanceFaq(),
  },
  ltx: {
    ...getEvergreenExampleFamilyCopy('es', 'LTX'),
    sectionTitles: ['Prompts para LTX 2.3 y 2.5', 'Compara Pro y Fast', '¿Cuánto costaría tu versión?'],
    summary: "LTX 2.5 Pro y Fast pueden crear una escena a partir de una voz grabada. En el modo de audio a video, usa una grabación de 2 a 10 segundos con Pro o de 2 a 20 segundos con Fast. La grabación marca el ritmo de la escena. Este modo no clona la voz. Los ejemplos de LTX 2.3 y LTX 2 conservan sus ajustes originales.",
    promptPatterns: "Describe el sujeto, la acción, el movimiento de cámara y el estilo visual. Prueba con “Una ceramista levanta un tazón azul bajo la luz de la mañana. La cámara se acerca lentamente”. Para comparar, conserva la acción y cambia el acercamiento por una toma fija.",
    strengthsLimits: "Usa la misma imagen inicial y mira los dos videos completos. ¿El sujeto sigue siendo reconocible cuando se mueve la cámara? Para reencuadrar sin prompt, Reframe de LTX 2.3 estándar conserva la duración original, hasta 60 segundos en 720p o 1080p. Esta función no está disponible en LTX 2.3 Fast, LTX 2.5 Fast ni LTX 2.5 Pro.",
    pricingNotes: "Si aparece un precio, es una estimación actual para crear otro video. Con LTX 2.5, el costo de animar una imagen o partir de un texto depende de la duración y la resolución del video. En el modo de audio a video, se calcula según la duración de la grabación. Revisa la cotización antes de generar.",
    faq: [
      {
        question: "¿Dónde encontrar ejemplos de prompts de LTX 2.3?",
        answer: "Busca los videos de LTX 2.3 Pro o LTX 2.3 Fast en la galería. Abre un ejemplo para ver el prompt original y los ajustes. En la ficha del modelo puedes consultar los modos disponibles. Usa “Siguiente” para ver ejemplos anteriores, incluidos los de LTX 2. La etiqueta de la versión los distingue de LTX 2.5.",
      },
      {
        question: "¿Cómo estructurar un prompt de LTX 2.3?",
        answer: "Empieza con el sujeto y una sola acción. Agrega el movimiento de cámara y el estilo visual. Para animar una imagen, describe qué cambia después del primer cuadro. Al comparar prompts, mantén la misma versión de LTX 2.3, la duración y el encuadre.",
      },
      {
        question: "¿Cuáles son los mejores ejemplos de prompts de LTX 2.5 para empezar?",
        answer: "Elige un video de LTX 2.5 con una sola acción fácil de seguir. Lee el prompt y vuelve a reproducir la toma. ¿Qué palabras describen el movimiento del sujeto? ¿Cuáles indican cómo se mueve la cámara?",
      },
      {
        question: "¿Cómo debería estructurar un prompt de LTX 2.5?",
        answer: "Describe la toma en el orden en que ocurre. Prueba con “Primer plano de un tazón azul sobre un torno de alfarero con luz suave. El torno gira cada vez más lento hasta detenerse. La cámara permanece fija”. Cambia una indicación a la vez para ver su efecto.",
      },
      {
        question: "¿Qué ajustes importan más en los resultados de LTX 2.5?",
        answer: "Al partir de texto o de una imagen, compara la duración, la relación de aspecto, la resolución y los cuadros por segundo. Para probar un movimiento de cámara, usa el mismo modelo y la misma imagen inicial. Si partes de un audio, revisa primero cuánto dura.",
      },
      {
        question: "¿Cómo debería escribir prompts para LTX 2.5 en imagen a video?",
        answer: "La imagen inicial ya muestra el sujeto y el entorno. Describe qué se mueve, qué queda fijo y cómo termina la toma. Para la foto de un tazón, prueba con “El tazón gira lentamente. La cámara se acerca hasta que el esmalte llena el encuadre”.",
      },
      {
        question: "¿Qué modelo LTX debería usar: LTX 2.5 Pro o LTX 2.5 Fast?",
        answer: "Si tu grabación de voz dura 12 segundos, elige Fast. Pro admite hasta 10 segundos de audio. Si la duración es compatible con los dos modelos, usa el mismo prompt y los mismos archivos, mira ambas tomas completas y compara las cotizaciones.",
      },
      {
        question: "¿Puedo usar una voz de referencia en el modo de audio a video de LTX 2.5?",
        answer: "Usa una grabación de voz como audio de entrada. Elige un fragmento de 2 a 10 segundos con Pro o de 2 a 20 segundos con Fast. Si no agregas una imagen inicial, necesitas un prompt. Prueba con “Ella levanta la mirada cuando el narrador hace una pausa”. Este modo no permite clonar la voz para que lea otro texto.",
      },
    ],
  },
  pika: {
    heroTitle: 'Ejemplos de video Pika 2.2',
    subtitle: 'Mira resultados Pika 2.2 y consulta el prompt, los ajustes y el precio actual estimado de cada video.',
    intro:
      'Explora los resultados Pika 2.2 viendo cada clip completo. Abre un video para consultar su prompt y sus ajustes, y adapta la idea en el estudio. Un ejemplo es un punto de partida: revisa el nuevo resultado y su presupuesto antes de usarlo.',
    promptPatterns:
      'Describe el sujeto, una acción clara, el estilo visual y una instrucción breve de cámara. Cambia una sola indicación a la vez durante las pruebas.',
    strengthsLimits:
      'Mira el clip completo para comprobar la coherencia del sujeto, la claridad del movimiento y el final. Una miniatura no muestra cómo funciona una transición.',
    pricingNotes:
      'La ficha muestra el precio actual estimado. La duración y los ajustes de salida afectan al nuevo presupuesto en el estudio; revísalo antes de generar variantes.',
    faq: [
      {
        question: '¿Cómo reutilizo bien un ejemplo de Pika?',
        answer: 'Abre la ficha para consultar el prompt y los ajustes. Adapta sujeto o estilo, y revisa el nuevo resultado sin suponer un movimiento idéntico.',
      },
      {
        question: '¿Estos ejemplos de Pika sirven para variantes de anuncios en redes sociales?',
        answer: 'Pueden inspirar variantes cortas. Revisa el clip completo, el formato y los requisitos de uso antes de publicar.',
      },
      {
        question: '¿Cómo mantengo costos estables en Pika?',
        answer: 'Elige la duración y los ajustes de salida, y consulta el presupuesto actual antes de cada serie.',
      },
    ],
  },
  hailuo: {
    ...getEvergreenExampleFamilyCopy('es', 'MiniMax (Hailuo)'),
    summary: "Cada ejemplo de MiniMax o Hailuo conserva el nombre del modelo que lo generó. Compara el movimiento, la continuidad y el audio, si lo tiene, en todo el video. Las fichas de H3 y H3 Max detallan las fuentes y los ajustes disponibles para tu proyecto.",
    promptPatterns: "Empieza por el sujeto, una acción clara y la dirección de cámara. Añade indicaciones de escena o sonido pertinentes para el modelo elegido. Si utilizas referencias, asigna una función clara a cada fuente autorizada y comprueba que el modelo admite esa entrada.",
    strengthsLimits: "Evalúa el resultado completo: identidad del sujeto, movimiento, encuadre y cualquier audio generado. H3 Max, H3 y los Hailuo anteriores tienen modos y opciones de salida diferentes. Un ejemplo muestra un resultado, sin garantizar coherencia perfecta ni controles idénticos en toda la familia. Recast y Relight de H3 Max son operaciones especializadas de origen, separadas de la creación con referencias mixtas. Recast acepta orígenes de 5–30 segundos, con planos de 15 segundos como máximo; Relight exige preparación a 24 fps y es el único que ofrece 2K. Los nuevos H3 Max Extend, Insert y Reframe siguen pendientes. Estas operaciones no se transfieren a H3 ni a los Hailuo anteriores.",
    pricingNotes: "Compara H3 y H3 Max con la misma idea y objetivo de salida. La ficha muestra una estimación actual para los ajustes indicados; el espacio de trabajo ofrece el precio actual para tu siguiente render. Valida un plano corto y amplía las versiones que cumplan tus criterios visuales.",
    faq: [
      {
        question: "¿Por qué MiniMax H3 y H3 Max aparecen en la galería Hailuo?",
        answer: "Esta galería reúne modelos de video MiniMax, incluidos H3, H3 Max y versiones anteriores de Hailuo. Cada video indica el modelo utilizado. Los ejemplos anteriores no representan las capacidades de H3 o H3 Max.",
      },
      {
        question: "¿Cómo elijo entre MiniMax H3 y H3 Max?",
        answer: "Abre la comparativa H3 frente a H3 Max y sus fichas. Compara las entradas admitidas, las resoluciones disponibles y el precio actual con tu objetivo de salida y revisa ejemplos del modelo exacto que quieres utilizar.",
      },
      {
        question: "¿Puedo reutilizar un ejemplo de MiniMax en mi espacio de trabajo?",
        answer: "Abre su ficha, revisa el prompt y los ajustes registrados y utiliza la acción de recrear. Añade tus propios medios necesarios y comprueba el precio actual antes de generar; un ejemplo público no da acceso a fuentes privadas.",
      },
    ],
  },
  grok: {
    heroTitle: 'Ejemplos y prompts de Grok Imagine Video 1.5',
    subtitle: 'Ejemplos de Grok Imagine Video 1.5 para texto a video, imagen inicial y clips guiados por referencia.',
    intro:
      'Explora Grok Imagine Video 1.5, desarrollado por xAI, con ejemplos a partir de texto, de una imagen inicial o de una a siete imágenes de referencia. La galería sirve para elegir una estrategia de entrada, no para asumir que un mismo prompt funciona en todos los modos. El texto es adecuado cuando la composición puede inventarse desde el brief. Una imagen inicial resulta más útil cuando el primer encuadre, la posición del sujeto, el producto, el vestuario o la paleta ya existen. Un conjunto de referencias encaja cuando cada fuente autorizada tiene una función distinta, como identidad, diseño de objeto, entorno o iluminación. Para leer un ejemplo, revisa juntos el prompt, el modo, la duración, la resolución, el encuadre y la salida aceptada. Una imagen atractiva no demuestra por sí sola fidelidad a las referencias, texto incidental legible, manos estables o continuidad hasta el último beat. Define criterios de aceptación antes del render y conserva revisión humana para semejanzas, derechos de las fuentes y seguridad de marca.',
    promptPatterns:
      'Para texto a video, define sujeto, acción, cámara y luz, y describe el final que debe seguir visible cuando termine el clip. Mantén una acción principal y una intención de cámara para poder diagnosticar los fallos de movimiento. Con una imagen inicial, describe solo lo que debe evolucionar: qué permanece fijo, qué se mueve, cómo reacciona la cámara y qué detalles visuales deben sobrevivir. No pidas al prompt rediseñar la fuente y conservarla exactamente al mismo tiempo. Para referencias, asigna una función clara a cada imagen en lugar de repetir todos sus detalles. Nombra las imágenes en orden, indica cuál controla a la persona, prenda, objeto, lugar o paleta y explica cómo se combinan esos papeles en una sola toma. Una o dos referencias precisas pueden ser más claras que siete fuentes contradictorias. Coloca las restricciones negativas después de la dirección positiva y resérvalas para riesgos visibles como logotipos no deseados, sujetos duplicados, extremidades extra, subtítulos accidentales o cortes de cámara. Al comparar dos prompts, cambia una sola variable y mantén estables las fuentes, la duración, la resolución y el encuadre.',
    strengthsLimits:
      'Empieza con texto, una imagen inicial o varias imágenes de referencia. Los flujos de texto e imagen pueden usar el nivel de salida superior que muestre la página del modelo, mientras el modo de referencia queda limitado a sus opciones visibles de 480p o 720p. La imagen inicial determina el encuadre en imagen a video, así que no debe inferirse una promesa separada de relación de aspecto. El modo referencia recibe imágenes, no un video fuente, una pista de audio o un documento genérico. Añadir referencias aumenta la complejidad de la dirección y no garantiza coherencia. Evalúa por separado la lectura inicial, identidad, movimiento, anatomía, geometría, texto o marcas de agua no deseados y beat final. La página no afirma audio nativo, ejecución directa en xAI, lip sync garantizado, tipografía perfecta ni controles ausentes del modo elegido. La cola, disponibilidad y cotización exacta pueden cambiar sin alterar el contrato creativo; consulta por ello los detalles en vivo y el presupuesto previo al render. Para una semejanza o producto sensible, ejecuta primero un diagnóstico corto, inspecciona todos los fotogramas y conserva una aprobación humana antes de publicar.',
    pricingNotes:
      'Comprueba el presupuesto con los ajustes elegidos antes de generar el video. Empieza con un diagnóstico corto a 480p o 720p para referencias, o una prueba de texto o imagen a 720p, antes de subir a los ajustes superiores disponibles en ese modo. La cotización de referencias debe recibir el número real de imágenes, no una suposición genérica de texto a video. Compara costos solo si coinciden modo, duración, resolución y cantidad de referencias. Conserva también los intentos rechazados en el registro de producción para no evaluar velocidad y estabilidad únicamente a partir de los ejemplos que salieron bien.',
    faq: [
      { question: '¿Grok puede partir de una imagen?', answer: 'Sí. Imagen a video utiliza una imagen inicial y pide al prompt dirigir el movimiento desde esa composición. Referencia a video admite un grupo de imágenes con funciones nombradas. Elige una imagen inicial cuando exista un único fotograma autoritativo y referencias cuando identidad, objeto, entorno o paleta procedan de fuentes autorizadas distintas.' },
      { question: '¿Cuántas referencias admite?', answer: 'El flujo de referencia admite de una a siete imágenes. La capacidad no es un objetivo: usa solo las fuentes necesarias, da a cada una un propósito distinto y elimina material redundante o contradictorio. Mantén también el orden de las imágenes al probar prompts para poder atribuir los cambios de fidelidad a la instrucción y no a una lista reordenada.' },
      { question: '¿Dónde puedo consultar los ajustes disponibles?', answer: 'La ficha de Grok Imagine Video 1.5 describe los controles de cada modo. Create muestra el precio actual según el modo, la duración, la resolución y las referencias elegidas.' },
      { question: '¿Cómo debería revisar un ejemplo de Grok?', answer: 'Comprueba si la composición inicial o las referencias nombradas siguen siendo reconocibles y puntúa después movimiento, cámara, anatomía, geometría, texto no deseado, marcas de agua y beat final. Revisa el clip completo, no solo la miniatura, y considera cualquier comportamiento pedido pero ausente como un dato de la prueba.' },
    ],
  },
  flux: {
    "metaTitle": "Ejemplos de FLUX 3, FLUX 3 Draft y FLUX 3 Max | MaxVideoAI",
    "heroTitle": "Ejemplos de FLUX 3, FLUX 3 Draft y FLUX 3 Max",
    "subtitle": "Explora videos de FLUX 3, FLUX 3 Draft y FLUX 3 Max con sus prompts y ajustes originales. Cada clip indica el modelo utilizado.",
    "heroLink": { "label": "Descubrir FLUX 3 Max", "href": "/es/modelos/flux-3-max" },
    "intro": "Explora videos de FLUX 3 y FLUX 3 Draft con sus prompts originales, ajustes y fuentes. Ambos ofrecen texto a video, animación de una imagen inicial, transiciones entre primer y último fotograma y un flujo Extend separado para continuar un clip. Draft permite explorar en 720p; FLUX 3 estándar tiene su propia opción de mayor resolución. FLUX 3 Max es una variante posentrenada de FLUX 3 Video de Black Forest Labs, con audio generado opcional, clips de 5 a 20 segundos, fotogramas clave temporizados y salida 720p o 1080p reescalada. Cada video conserva el modelo exacto que lo generó. Compara los controles y la cotización actual del modelo elegido antes de crear un nuevo clip.",
    "promptPatterns": "Describe una escena clara: un sujeto, una acción física, un movimiento de cámara y un final. Para imagen a video, explica qué se mueve mientras mantienes la composición inicial. Para unir un primer y un último fotograma, utiliza imágenes compatibles y describe el movimiento entre ambas. Con el audio de Max activado, identifica al hablante, escribe sus palabras entre comillas y describe el ambiente sonoro. Ajusta la longitud del diálogo a la duración. Revisa el resultado completo, incluidos movimiento, manos, reflejos y sonido.",
    "strengthsLimits": "Compara Max, estándar y Draft con el mismo brief y evalúa cada resultado por separado. Un clip Draft o estándar no demuestra la calidad de Max. Las imágenes guían la toma, sin garantizar identidad o geometría perfectas. Max ofrece audio opcional y 1080p mediante reescalado. Estándar y Draft tienen sus propios controles, incluido el flujo Extend separado. Consulta la página del modelo elegido para conocer los límites de entrada y los ajustes disponibles. FLUX 3 estándar y Draft también aceptan 1–10 fotogramas indexados. FAST Edit pertenece solo a FLUX 3 estándar a 720p y hereda duración, encuadre y audio del origen. Enhance exige tu propio Draft nativo elegible y una caché emparejada verificada; un MP4 público o un resultado Draft Extend no la aporta. Enhance tiene su cotización separada y no se transfiere a Max.",
    "pricingNotes": "La cotización depende del modelo, la duración, la resolución y el modo. Revisa el precio antes de generar y conserva los mismos ajustes al comparar dos modelos. El monto mostrado en MaxVideoAI es el precio al cliente; una promoción del proveedor no promete un descuento equivalente al cliente.",
    "faq": [
      {
        "question": "¿Qué videos se generaron con FLUX 3 Max?",
        "answer": "Consulta la etiqueta del modelo de cada video. La galería también contiene videos de FLUX 3 estándar y Draft que conservan sus etiquetas originales."
      },
      {
        "question": "¿FLUX 3 Max puede generar audio?",
        "answer": "Sí. Activa el audio generado y describe diálogo, música o ambiente en el prompt. Puedes desactivarlo para obtener un clip sin sonido."
      },
      {
        "question": "¿Puedo aportar un primer y un último fotograma?",
        "answer": "Sí. Elige ese flujo y aporta ambas imágenes. Mantén un sujeto y una perspectiva compatibles y describe una transición plausible."
      },
      {
        "question": "¿Puedo guiar FLUX 3 Max con fotogramas clave temporizados?",
        "answer": "Sí. Coloca de 1 a 10 imágenes en posiciones elegidas de la línea de tiempo a 24 fps. Guían estados visuales en momentos concretos; no son referencias libres de personajes ni cortes de montaje garantizados. Describe el movimiento entre imágenes compatibles y revisa las transiciones obtenidas."
      },
      {
        "question": "¿Qué modelo FLUX puede ampliar un video?",
        "answer": "Usa el flujo Extend separado de FLUX 3 estándar o FLUX 3 Draft. La integración Max tiene sus propios modos de generación."
      }
    ]
  },
};
