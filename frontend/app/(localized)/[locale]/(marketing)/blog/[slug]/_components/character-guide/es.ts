import type { GuideCopy } from './en';

export const es: GuideCopy = {
  accent: 'personajes de IA coherentes',
  create: 'Crear mi personaje',
  choose: 'Comparar modelos',
  library: 'Mis personajes',
  nav: [
    'Retrato',
    'Vestuario',
    'Cambiar de modelo',
    'Comparar',
    'Siguiente plano',
    'Más videos',
    'Editar',
    'Continuidad',
  ],
  hero: ['Retrato original', 'En el set', 'En el avión'],
  intro:
    'Tapa con el dedo la gorra roja de Sol. ¿Todavía lo reconoces? Usamos el mismo retrato en HappyWan y en Seedance. Aunque cambien la chaqueta o el escenario, volvemos a esa foto para comprobar que la cara siga siendo la suya.',
  portrait: 'Empieza con un retrato que puedas volver a usar',
  steps: [
    'En **Character Studio**, agrega en **Identidad** una foto o un dibujo que tengas permiso de usar. ¿Solo tienes una idea? Elige **Explorar → Empezar de cero**.',
    'Selecciona **Retrato**. Ilumina bien la cara para que se vean los dos ojos, la mandíbula y la línea del cabello. Evita las manos frente al rostro. Revisa el precio y pulsa **Generar personaje**.',
    'En **Mis imágenes**, selecciona **Guardar personaje**, ponle un nombre y guarda los cambios. Lo encontrarás en **Mis personajes**.',
  ],
  saved:
    '¿No encuentras al personaje? “Guardar en Mis medios” guarda la foto. Vuelve a Mis imágenes y elige “Guardar personaje” para poder usar esa identidad en otras escenas.',
  extendMode: 'Extender',
  screenNote: 'Capturas de la interfaz en inglés.',
  screens: ['Explorar', 'Personaje guardado'],
  academy: 'Ver los pasos en pantalla',
  prompts: ['Retrato', 'Otra pose', 'El banco · prompt adaptado', 'Siguiente plano', 'Palomitas · prompt adaptado'],
  portraitPrompt:
    'Crea el retrato de una proyeccionista adulta que trabaja en las funciones de medianoche. Cabello corto, negro y rizado, una ceja más alta que la otra y una sonrisa de lado. Encuádrala de la cintura para arriba, de frente, con luz natural pareja y una pared lisa detrás. Deja a la vista las dos orejas y el cuello de la camisa.',
  looks: 'Cómo cambiar de ropa y de pose sin perder el parecido',
  outfit: 'Primero cambia el vestuario',
  clothes: [
    'En **Mis personajes**, abre la identidad original y elige **Nuevo look**. Agrega una **Referencia de ropa**. Si otra persona lleva puesta la chaqueta, especifica qué detalles quieres conservar de la prenda. Para esta primera prueba mantén la luz y la pose del retrato.',
    'Revisa el precio, genera el look y compara los ojos y el mentón con el original. ¿Te convence? Pulsa **Guardar look**. Para el siguiente cambio de ropa, vuelve a la identidad original. Así evitas que una pequeña diferencia en la cara se repita en todo el vestuario.',
  ],
  sheet: 'Ahora prueba de perfil',
  views: [
    'Elige **Hoja de personaje** para obtener cuatro vistas de cuerpo entero. Incluye los primeros planos para comparar la cara desde esos mismos ángulos. Antes de usar el perfil, revisa la nariz y el mentón en la vista frontal.',
    'Para probar tres poses, abre **Imagen** y elige un modelo que acepte imágenes de referencia. Usa el mismo look en las tres pruebas y cambia solo la acción. Si tienes una cuadrícula, recorta el panel que más se parezca al plano que quieres.',
  ],
  sheetCaption: 'Otro personaje · Cuatro vistas de cuerpo entero y cuatro retratos',
  sheetLink: 'Crear una ficha de personaje',
  image: 'Probar en Imagen',
  posePrompt:
    'Usa el primer retrato para la cara y la segunda foto para la chaqueta color vino con ribete dorado. Conserva los rizos y la diferencia de altura entre las cejas. De perfil, se inclina sobre el mostrador para pasar un boleto por debajo del vidrio. La mano no le tapa la cara.',
  transfer: 'Cómo llevar al mismo personaje a otro modelo',
  casting: 'Tú y yo ya conocemos a Sol. El siguiente modelo necesita su retrato.',
  source:
    'Para la toma en el set le dimos a **HappyWan** el retrato del inicio de la página y seis segundos de voz. Para el banco usamos esos dos archivos en **Seedance 2.6** y agregamos tres imágenes para guiar la acción. Escucha ambas tomas. Hasta con la misma muestra de voz cambia la interpretación.',
  voice: 'Voz original · 6 s',
  watch: 'Ver el prompt y las referencias',
  tryPortrait: 'Probar con mi retrato',
  refs: 'Las tres imágenes que agregamos para la escena del banco',
  actions: ['El deslizamiento', 'La mirada', 'El cambio de altura'],
  directing: [
    [
      'Agrega el retrato',
      'En **Crear → Video**, elige el modelo debajo de Prompt. Abre **Referencias → Imágenes**. Sube primero el retrato o selecciónalo en Medios. Revisa la miniatura.',
    ],
    [
      'Dale una función a cada archivo',
      'Agrega las imágenes de la escena por separado y revisa el orden. Si el modelo acepta audio, incluye una muestra de voz autorizada e indica a qué personaje le corresponde.',
    ],
    [
      'Deja libre el inicio',
      'Aquí dejamos vacíos los campos de imagen inicial y final. Queríamos empezar con la bolsa deslizándose por el piso. El retrato sirve para elegir al actor. Sería raro abrir un asalto con una foto de identificación.',
    ],
  ],
  bankPrompt:
    'Toma de la imagen 1 la cara del director, la barba de pocos días, la gorra roja hacia atrás y la chaqueta azul. Usa el audio 1 solo como referencia para su voz. Usa las imágenes 2 a 4 para el deslizamiento, el encuentro cara a cara y el cambio de altura. Empieza con la bolsa en movimiento. Mantén al director a la izquierda y al asaltante a la derecha. El asaltante repite la pregunta “Who are you talking to?” dos veces, en inglés. Primero sospecha que el director lleva un micrófono oculto. La segunda vez le preocupa que se haya golpeado la cabeza.',
  dialogue:
    '“¿Con quién hablas?” Escucha la misma pregunta dos veces. La primera, el asaltante desconfía de Sol. La segunda, está preocupado por él.',
  checks:
    'Revisa la duración, el encuadre, el sonido y el precio antes de generar. Abre el resultado en Actividad. Vuelve al momento en que Sol se gira hacia el otro actor para comparar su perfil con el retrato.',
  pick: '¿Qué modelo te conviene para esta toma?',
  recommendations: [
    'Para un presentador que habla a cámara en varios videos, empezaríamos con **HappyWan** y un retrato. Si entra un segundo actor y la cámara tiene que quedar en un lugar preciso, usaríamos **Seedance 2.6** con unas fotos que guíen la acción.',
    '¿Vas a usar **Kling 4.5 Preview**? Abre Imagen y usa el retrato para situar al personaje en el nuevo escenario. Revisa la cara y guarda el resultado. Usa ese fotograma como imagen inicial en Kling y describe el movimiento.',
  ],
  filters: ['Todos los modelos', 'Retrato', 'Retrato + voz', 'Imagen inicial'],
  columns: ['Modelo', 'Qué archivos usar', 'Duración', 'En Crear'],
  modes: ['Referencias', 'Imagen a video'],
  try: 'Probar',
  all: 'Todos los modelos',
  uses: {
    happywan:
      'El retrato y la voz de tu presentador. Separa las indicaciones de tono de las palabras que se escuchan en la muestra.',
    seedance:
      'Un retrato por cada personaje que habla. Asigna los diálogos por nombre y agrega las imágenes del escenario por separado.',
    wan: 'Un retrato y una foto del abrigo. Aclara de qué imagen debe tomar la cara y de cuál la ropa.',
    prime:
      'Una persona y la foto del producto. Indica con qué mano lo sostiene y cuándo debe mostrar la etiqueta a cámara.',
    kling:
      'Un retrato y, si lo necesitas, una imagen inicial para fijar el encuadre. Mantén la dirección del movimiento al cambiar de ángulo.',
    preview:
      'Una imagen inicial con la cara y el vestuario correctos. Agrega una imagen final si quieres terminar en una pose específica. Este modo no tiene un campo aparte para el retrato.',
    previous:
      'Una imagen de la escena que ya aprobaste. Describe el movimiento desde esa pose hasta la expresión final.',
    minimax:
      'Un retrato y una imagen inicial. Para un primer plano con diálogo, agrega una muestra de voz limpia y empieza con un gesto sutil.',
  },
  note: 'Verificado el 2 de enero de 2027 para los modos indicados. “Retrato + voz” admite una muestra de audio aparte. Duraciones por clip. Revisa el precio en Crear.',
  duo: '¿Y si hay dos personajes?',
  partners:
    'En **Every Floor** usamos una imagen para Sol, otra para Nova, otra para la ciudad y otra para el auto. Cuando pasan muchas cosas en el mismo plano, dale a cada persona una acción. Nova maneja. Sol busca su cinturón de seguridad. Así el modelo sabe de quién son las manos en el volante.',
  cuts: 'Con Seedance 2.6 o Kling 4.5 Preview, pedir varios planos en un solo prompt puede ayudar a mantener los mismos rostros entre cortes.',
  roles: ['Sol · resultado', 'Nova · conductora', 'Escenario', 'Auto'],
  duoNote:
    'El retrato de Sol que viste al inicio fue la primera referencia. El primer plano en el taxi es el resultado. Las imágenes 2 a 4 son las demás referencias.',
  attach: 'Cómo agregar referencias',
  keep: '¿Qué fotograma elegirías?',
  snow: 'Imagina que el siguiente plano es un acercamiento en la playa. ¿Qué fotograma de **Stay With the Bag** usarías para mantener la cantidad de nieve que lleva Sol en la gorra? Prueba las cuatro opciones. Nosotros usaríamos el retrato original para la cara y un fotograma de esta toma para el estado de la ropa.',
  tips: [
    'La cara se ve bien y la chaqueta sigue seca. Sirve para otro ángulo en el avión. Todavía no hay nieve.',
    'Funciona para la transición entre escenarios. Para la identidad, elige otro fotograma. La cara apenas se distingue.',
    'Buena opción para otro ángulo en la montaña. Aquí importan más el agarre de la bolsa y la dirección del movimiento que la mirada.',
    'Nuestra elección para la playa. Usa la chaqueta mojada y la nieve en la gorra. Agrega el retrato original por separado para la cara.',
  ],
  reuse: [
    [
      'Otro ángulo',
      'Pausa el video en un fotograma nítido. Expórtalo desde tu editor sin los controles del reproductor. En **Referencias → Imágenes**, agrega primero el retrato y luego el fotograma. Indica qué detalles conservar.',
    ],
    [
      'El instante siguiente',
      'Para empezar con ese mismo encuadre, usa el fotograma como imagen inicial. Con un look guardado, ve a **Medios → Personajes** y elige **Animar esta imagen → Imagen inicial → Añadir**.',
    ],
    [
      'Con ayuda de Milo',
      'Si la línea de tiempo de Studio te permite adjuntar un fotograma, pausa la toma y agrégalo al borrador. Pídele a Milo que conserve la chaqueta mojada. Revisa las referencias en la cotización.',
    ],
  ],
  nextPrompt:
    'La imagen 1 define la cara de Sol. Toma la chaqueta mojada, la gorra y la nieve de la imagen 2. Coloca la cámara a ras de la arena, frente a él. Ve un cangrejo en la bolsa, deja de hablar y baja la mirada. Al inclinar la cabeza, cae un poco de nieve de la gorra.',
  again: 'El mismo presentador la próxima semana',
  close:
    'Ten a mano un primer plano bien iluminado. Para estas tres grabaciones con HappyWan usamos un segundo retrato de Sol. Cambiaron la habitación, la luz y los objetos. El archivo fue siempre el mismo. Desliza para comparar las tomas cuando se acerca a cámara.',
  shared: 'Un primer plano · tres grabaciones',
  films: [
    'Indica cómo ilumina la llama al personaje. Un retrato con luz neutra te permite cambiar la iluminación sin preparar otra referencia para cada lugar.',
    'Conservamos el primer plano y usamos unos segundos de la voz del presentador de The Small. Otra foto sirvió para el escenario. Así recuperas al presentador sin reconstruir el cuarto de la semana pasada.',
    'Usa una referencia aparte para la habitación e indica al actor por dónde moverse. Revisa su cara cuando se acerca al lente. Guarda la toma original antes de editar.',
  ],
  repair: 'Cuando solo necesitas corregir cinco segundos',
  edit: 'Te gusta la toma, pero el vestuario cambia durante cinco segundos. Recorta ese fragmento dejando unos fotogramas de margen a cada lado. En **HappyWan → Modificar**, adjunta el clip en **Video que modificar**. Explica qué cambia y qué se conserva. En tu editor, alinea el gesto antes de reemplazar el fragmento. Escucha el audio en ambos cortes.',
  tub: 'Cómo cambiar el uniforme a mitad de la escena',
  popcorn: [
    'Usamos los primeros cinco segundos de la cocina y una foto de la cubeta de palomitas. La cara ya estaba en el video. No agregamos otro retrato. Al resultado le faltaron tres fotogramas a 24 fps. Revisa el final antes de volver a la toma original.',
    'En el segundo 1,65, mira la boca cuando levanta la cubeta. Luego fíjate en los dedos al bajarla. Si las manos se resbalan, describe el gesto con más precisión. ¿Dónde apoya el peso? ¿En qué momento la suelta?',
  ],
  modify: 'Editar un fragmento',
  extend: 'Cómo extender un video',
  tubPrompt:
    'Conserva la cara, el ritmo del habla, el movimiento de cámara y la cocina del video original. Viste al personaje con un uniforme de acomodador de cine color vino y un gorro a juego. Usa la foto solo para la cubeta de palomitas. La sostiene por la base, la levanta junto a la cara y la deja sobre la mesa justo a tiempo para chasquear los dedos.',
  stunt: '¿Y si conservas la acrobacia y le das el papel a un gorila?',
  gorilla:
    'Le dimos a HappyWan en modo Modificar la persecución original y el retrato del gorila. Fíjate en cómo aterriza, corre y apoya las manos en las puertas. Para el final elegimos **Extender**, agregamos la toma del gorila y pedimos siete segundos más. Precisamos dónde estaban las manos y pedimos ver el otro lado de las puertas. Unimos los dos clips en la edición.',
  recast: '¿Cuándo conviene usar Recast?',
  why: 'En Mis personajes, selecciona el retrato o el look que quieres usar en Recast. El modelo se elige automáticamente según lo que quieras conservar de la actuación.',
  methods: ['Seguir la toma', 'Nueva toma'],
  timing: [
    'Elige una toma continua en MP4 o MOV, de 24 a 60 fps y hasta 100 MB. El video define el encuadre y la duración prevista. Si subes una toma de 12 segundos, el modelo intentará mantener esa duración.',
    'Elige otro encuadre y otra duración. Puedes agregar un video de referencia de hasta 15 segundos. La referencia y el resultado deben sumar 30 segundos como máximo. Una guía de 10 segundos deja hasta 20 para la nueva toma.',
  ],
  recastLink: 'Abrir Recast',
  methodLink: 'Comparar las opciones',
  troubleshoot: 'Si la cara sigue cambiando',
  train:
    'En un plano abierto con mucho movimiento, revisa primero la silueta y la chaqueta. Espera a ver bien los ojos antes de decidir si hay que rehacer la cara.',
  end: 'Prueba una toma más',
  challenge:
    'Haz que tu personaje se gire hacia alguien que está fuera de cuadro. Si lo reconoces de perfil, ya tienes una buena base para seguir con la escena.',
};
