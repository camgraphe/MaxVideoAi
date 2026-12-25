import type { Decisions } from './tool-decisions';

export const decisionsEs: Decisions = {
  angle: {
    question: '¿Puedo cambiar el ángulo de cámara de un video existente?',
    answer: 'Angle genera una nueva vista fija a partir de una imagen. Para preparar un contraplano, extrae un fotograma del video, cambia el punto de vista en MaxVideoAI y usa el resultado como primer fotograma de otro plano.',
    cases: [
      ['Diálogo', 'Fíjate en la dirección de la mirada. Comprueba la posición del otro actor en el contraplano.'],
      ['Plano de producto', 'Gira una vista frontal 45° para mostrar la profundidad. Compara el lateral nuevo con una foto real del producto.'],
      ['Detalles ocultos', 'La IA imagina las superficies que no se ven. Revisa las orejas, las asas, las letras y los reflejos.'],
    ],
    related: 'Planifica ambos ángulos en un storyboard',
  },
  'character-builder': {
    question: '¿Cómo mantener al mismo personaje en varios planos?',
    answer: 'Guarda un retrato nítido en Character Studio. Reutilízalo en los primeros planos y crea una hoja de personaje para los cambios de ángulo o de vestuario. Revisa los rasgos en cada toma.',
    cases: [
      ['Primer plano', 'Elige una luz uniforme. Compara los ojos, la línea del cabello y un rasgo distintivo.'],
      ['Plano general', 'Muestra la silueta y el vestuario desde varios ángulos. Simplifica los accesorios pequeños.'],
      ['Cambio de actor', 'Combina el retrato con una actuación en video en Recast. Revisa el primer giro y el momento en que una mano cruza la cara.'],
    ],
    related: 'Compara los dos métodos de Recast',
  },
  'background-removal': {
    question: '¿Cómo quito el fondo de un video para que quede transparente?',
    answer: 'En MaxVideoAI, elige un fondo transparente y exporta en WebM VP9 con canal alfa. Prueba el video sobre un color vivo en tu editor. Los reproductores que ignoran el canal alfa pueden mostrar negro o el fondo original. Elige un color sólido si necesitas ocultar la escena original.',
    cases: [
      ['Superposición web', 'Prueba el WebM en el navegador y sobre el fondo de la página. Fíjate en el pelo y los gestos rápidos.'],
      ['Entrega en MP4 o MOV', 'Elige un color que no aparezca en el sujeto. Elimínalo con la función de croma de tu editor si necesitas transparencia.'],
      ['Otro escenario', 'Para colocar un producto en otra habitación, describe el entorno en el editor de video de producto. Revisa que el objeto se mantenga fiel al original.'],
    ],
    related: 'Cambia el escenario de una toma de producto',
  },
  upscale: {
    question: '¿Puedo ampliar un video de 1080p a 4K?',
    answer: 'Sí. En MaxVideoAI, elige 2× para pasar de 1920 × 1080 a 3840 × 2160. Al duplicar el ancho y la altura, cada fotograma contiene cuatro veces más píxeles.',
    cases: [
      ['Video vertical', 'Un original de 1080 × 1920 pasa a 2160 × 3840 con 2×. La resolución se aplica al lado más corto.'],
      ['Original pequeño', 'Un plano de 640 × 360 alcanza 2560 × 1440 con 4×. El método Detalle no puede llevar ese archivo directamente a 2160p.'],
      ['Imagen con ruido', 'Si el grano parpadea o los bordes dejan estelas, limpia un fragmento y compáralo a tamaño real antes de ampliar el video entero.'],
    ],
    related: 'Distingue desenfoque, ruido y compresión',
  },
  'video-restoration': {
    question: '¿Qué corrección de video pruebo primero?',
    answer: 'Pausa el video mientras se mueve el sujeto y compáralo con un objeto fijo. En MaxVideoAI, elige la corrección según el origen del defecto.',
    cases: [
      ['Estelas en movimiento', 'Prueba la corrección del desenfoque de movimiento. Si el fondo está nítido y la cara sigue borrosa en reposo, revisa el enfoque.'],
      ['Ruido en las sombras', 'Reduce el ruido para el grano aleatorio. Los cuadrados en los bordes sugieren compresión excesiva. Prueba la restauración.'],
      ['Fotogramas nítidos con saltos', 'Prueba una frecuencia de fotogramas mayor. Revisa los cortes y los objetos que se cruzan. El video mantiene su velocidad.'],
    ],
    related: 'Comprueba el enfoque de una toma',
  },
  'motion-transfer': {
    question: '¿Cómo copio el movimiento de un video a un personaje?',
    answer: 'En Motion Transfer, combina una imagen del personaje y un video del movimiento completo. «Seguir los gestos» guía la postura y el ritmo. Para cambiar al actor dentro de la toma original, empieza con Recast.',
    cases: [
      ['Paso de baile', 'Deja los pies a la vista y espacio alrededor de las manos. Elige un personaje de proporciones similares.'],
      ['Gesto de 7,5 segundos', '«Seguir los gestos» genera 8 segundos y conserva 7,5. El precio cubre la duración generada. Comprueba el último compás.'],
      ['Diálogo', 'La postura por sí sola no determina el movimiento de los labios. Graba la frase aparte si necesitas sincronizar cada palabra.'],
    ],
    related: 'Descubre cuándo usar Recast',
  },
  'product-photo-editor': {
    question: '¿Cómo pongo un fondo nuevo en una foto de producto?',
    answer: 'Empieza con una foto nítida en MaxVideoAI. Describe el entorno, la dirección de la luz y los detalles que deben quedar visibles. Añade otra imagen si tienes un fondo concreto en mente.',
    cases: [
      ['Ejemplo de instrucción', '«Coloca el bolso rojo en el andén mojado de una estación. Ilumínalo desde la izquierda. Mantén visibles el cierre plateado, la correa y las costuras».'],
      ['Letra pequeña', 'Elige «Detalles finos» y lee el texto a tamaño real. Conserva el archivo original de la etiqueta para las menciones que deban ser exactas.'],
      ['Sombras', 'Comprueba que la sombra toca la base y se aleja de la luz. Cuenta las asas y correas.'],
    ],
    related: 'Cambia el entorno de un video de producto',
  },
  'product-video-editor': {
    question: '¿Puedo cambiar la luz sin perder el movimiento de cámara?',
    answer: 'Elige «Retocar la toma» en el editor de video de producto de MaxVideoAI. Usa el encuadre y la duración del original. Describe la luz y comprueba el movimiento y el producto durante toda la toma.',
    cases: [
      ['Toma original', 'Usa un fragmento continuo de 2 a 45 segundos a 24–60 fps. Corta antes del siguiente ángulo. El archivo debe pesar como máximo 100 MB.'],
      ['Ejemplo de instrucción', '«Mantén el movimiento de cámara que sigue al bolso. Cambia la luz del techo por luz fría de ventana. Conserva el cierre plateado y el cuero rojo».'],
      ['Revisión final', 'Compara el principio y el final. Avanza fotograma a fotograma para revisar los reflejos, las etiquetas y el contacto de las manos.'],
    ],
    related: 'Aísla el producto sobre un fondo transparente',
  },
  'lip-sync': {
    question: '¿Puedo sincronizar una foto o un video con mi propia voz?',
    answer: 'Sí. MaxVideoAI Lip Sync acepta un retrato o un video de un rostro y una voz grabada. Usa una sola boca bien visible. Revisa la primera consonante, los silencios y la última palabra.',
    cases: [
      ['Retrato', 'Elige «Toma corta» para 2–15 segundos o «Toma larga» para una frase de hasta 45 segundos.'],
      ['Video', 'En una toma larga, elige fragmentos de igual duración. Una voz de 12 segundos necesita un video de 12 segundos a 24–60 fps.'],
      ['Voz', 'Usa un MP3 o WAV de hasta 15 MB. Recorta el silencio inicial y asegúrate de tener permiso para reproducir la voz.'],
    ],
    related: 'Añade subtítulos al plano terminado',
  },
  subtitles: {
    question: '¿Conviene exportar en SRT, WebVTT o MP4 con subtítulos?',
    answer: 'MaxVideoAI permite descargar una pista de texto editable o integrar el texto en el video. Elige SRT o WebVTT para que el público pueda desactivar los subtítulos. El MP4 muestra el mismo diseño a todos.',
    cases: [
      ['SRT', 'Modifica las palabras o el tiempo en un editor compatible. Guarda el archivo con el video original.'],
      ['WebVTT', 'Usa un archivo .vtt para un reproductor web compatible. Revisa los primeros y últimos subtítulos después de subirlo.'],
      ['MP4 con subtítulos', 'Necesitas un video para integrar el estilo en la imagen. Si solo tienes audio, exporta una pista de texto.'],
    ],
    related: 'Sincroniza un rostro con una nueva voz',
  },
  'video-focus-fix': {
    question: '¿Puede la IA corregir un video mal enfocado?',
    answer: 'MaxVideoAI puede mejorar un rostro ligeramente desenfocado en una foto o un video. La IA también puede inventar detalles. No puedes verificar una letra que nunca se vio con claridad en el original.',
    cases: [
      ['Desenfoque en reposo', 'Pausa antes del movimiento. Prueba la intensidad normal y luego la fuerte si los ojos siguen borrosos. Revisa los contornos de las pestañas.'],
      ['Desenfoque en un giro', 'Si las estelas solo aparecen al moverse, corrige el desenfoque de movimiento. Compara un borde móvil con un objeto fijo del mismo plano.'],
      ['Antes de entregar', 'Reproduce el fragmento a velocidad normal. Revisa la textura de la piel y la sincronización del sonido.'],
    ],
    related: 'Compara las correcciones de video',
  },
};
