import type { AppLocale } from '@/i18n/locales';
import type { AcademyLesson } from './catalog';

export const questionHeadings = { en: 'Common questions', fr: 'Questions fréquentes', es: 'Preguntas frecuentes' };
const questions = [
  {
    ids: ['10', '12'],
    en: ['How do I make a video start on my photo?', 'Use the start image slot on a model that supports it. A reference image can guide the subject and lighting while leaving the opening frame up to the model.'],
    fr: ['Comment faire commencer une vidéo par ma photo ?', 'Placez la photo dans le champ de l’image de départ sur un modèle compatible. Une image de référence peut guider le sujet et la lumière tout en laissant au modèle le choix du premier cadre.'],
    es: ['¿Cómo hago que un vídeo empiece con mi foto?', 'Usa el campo de imagen inicial en un modelo compatible. Una imagen de referencia puede guiar el aspecto del sujeto y la luz, pero deja al modelo elegir el primer encuadre.'],
  },
  {
    ids: ['03'],
    en: ['Where can I see the cost of my shot?', 'Choose a model and set the duration, resolution and number of outputs. Check the current total beside Generate. The pricing page lets you compare preset examples.'],
    fr: ['Où voir le prix de mon plan ?', 'Choisissez le modèle, la durée, la résolution et le nombre de résultats. Lisez le total à côté de Générer. La page des tarifs permet de comparer des exemples de réglages.'],
    es: ['¿Dónde puedo ver el precio del plano?', 'Elige el modelo, la duración, la resolución y el número de resultados. Consulta el total junto a Generar. La página de precios permite comparar ejemplos de configuración.'],
  },
  {
    ids: ['16', '17'],
    en: ['Can I change a clip I already have?', 'Use Modify to change something inside the shot, such as the color of a wall. Use Extend to add action after the last frame. Check that the selected model supports your input and mode.'],
    fr: ['Puis-je retravailler un clip existant ?', 'Utilisez Modifier pour changer un détail du plan, par exemple la couleur du mur. Pour ajouter une action après la dernière image, choisissez Prolonger. Vérifiez que le modèle accepte votre fichier et le mode choisi.'],
    es: ['¿Puedo cambiar un clip que ya tengo?', 'Usa Modificar para cambiar un detalle del plano, como el color de una pared. Para añadir una acción tras el último fotograma, elige Extender. Comprueba que el modelo admite el archivo y el modo elegido.'],
  },
  {
    ids: ['31'],
    en: ['Does applying a prompt from Milo start the video?', 'Use prompt puts Milo’s suggestion into your draft. You can edit it, check the settings and read the quoted cost before you start the video.'],
    fr: ['Appliquer le prompt de Milo lance-t-il la vidéo ?', 'Le bouton Utiliser le prompt place la suggestion dans votre brouillon. Vous pouvez la modifier, vérifier les réglages et consulter le prix avant de lancer la vidéo.'],
    es: ['¿Aplicar el prompt de Milo inicia el vídeo?', 'Usar prompt coloca la sugerencia de Milo en el borrador. Puedes editarla, comprobar los ajustes y consultar el precio antes de iniciar el vídeo.'],
  },
  {
    ids: ['32', '33', '16', '35'],
    en: ['How do I make a longer video from several AI clips?', 'Give Milo the total running time and ask for a shot list in Studio. In a 14-second ad, try two seven-second shots. For more of the same action, check whether Extend accepts the clip. For a new scene, review the next shot’s price and join the clips on the timeline.'],
    fr: ['Comment faire une vidéo plus longue avec plusieurs clips IA ?', 'Dans Studio, donnez à Milo la durée totale et demandez un découpage. Pour une publicité de 14 secondes, essayez deux plans de sept secondes. Pour continuer le même geste, vérifiez si Prolonger accepte le clip. Pour changer de scène, consultez le prix du plan suivant et assemblez les prises sur la timeline.'],
    es: ['¿Cómo hago un vídeo más largo con varios clips de IA?', 'En Studio, indica a Milo la duración total y pídele una lista de planos. Para un anuncio de 14 segundos, prueba dos planos de siete segundos. Si quieres continuar la misma acción, comprueba si Extender admite el clip. Para cambiar de escena, revisa el precio del siguiente plano y une los clips en la línea de tiempo.'],
  },
  {
    ids: ['23', '24', '34'],
    en: ['How do I keep the same character across scenes?', 'Save the character in Character Studio. In Media, open Characters and choose the same look for the next shot. When you brief Milo, identify the portrait as the casting reference. Check the face, hairline and clothing at the cut. The model can still change details when the character turns.'],
    fr: ['Comment garder le même personnage dans plusieurs scènes ?', 'Enregistrez le personnage dans Character Studio. Dans Médias, ouvrez Personnages et choisissez la même apparence pour le plan suivant. Indiquez à Milo quel portrait sert de référence pour le casting. Au raccord, vérifiez le visage, la ligne des cheveux et les vêtements. Un détail peut changer quand le personnage se tourne.'],
    es: ['¿Cómo mantengo el mismo personaje en varias escenas?', 'Guarda el personaje en Character Studio. En Medios, abre Personajes y elige el mismo aspecto para el siguiente plano. Indica a Milo qué retrato sirve de referencia para el reparto. Al pasar de un plano a otro, comprueba la cara, la línea del pelo y la ropa. Algún detalle puede cambiar cuando el personaje gira.'],
  },
  {
    ids: ['27', '33', '35', '22'],
    en: ['How can I turn a script into a video without filming myself?', 'Start with Voice over. Listen to the recording of your script and mark the pauses. Give Milo one visual action per passage and ask for a timed storyboard. Arrange the finished shots on the Studio timeline. Once the edit is final, create subtitles and check the first spoken word.'],
    fr: ['Comment passer d’un texte à une vidéo sans me filmer ?', 'Commencez par la voix off. Écoutez la version enregistrée de votre texte et repérez les pauses. Donnez à Milo une action visuelle par passage et demandez un storyboard minuté. Montez les plans terminés dans Studio. Une fois le montage fixé, créez les sous-titres et vérifiez le premier mot prononcé.'],
    es: ['¿Cómo convierto un guion en un vídeo sin grabarme?', 'Empieza por la voz en off. Escucha la grabación del guion y marca las pausas. Propón a Milo una acción visual por fragmento y pídele un guion gráfico con tiempos. Ordena los planos en la línea de tiempo de Studio. Cuando el montaje esté listo, crea los subtítulos y comprueba la primera palabra que se oye.'],
  },
  {
    ids: ['30', '34', '25', '35'],
    en: ['How do I cut a music video to the beat of my song?', 'If you already have the song, start with the chorus and mark one strong beat. If you use Song, time the actual recording first. Tell Milo which file sets the rhythm. Use a short performance as a movement reference, then trim the edit so the step lands on the beat. Check each cut by ear.'],
    fr: ['Comment monter un clip au rythme de ma chanson ?', 'Si vous avez déjà la chanson, partez du refrain et repérez un temps fort. Si vous utilisez le mode Musique chantée, mesurez d’abord la durée du morceau obtenu. Dites à Milo quel fichier donne le rythme. Prenez un court extrait dansé comme référence de mouvement, puis ajustez la coupe pour que le pied se pose sur le temps fort. Vérifiez chaque raccord à l’oreille.'],
    es: ['¿Cómo monto un videoclip al ritmo de mi canción?', 'Si ya tienes la canción, empieza por el estribillo y marca un tiempo fuerte. Si usas Canción, mide primero la duración real de la grabación. Indica a Milo qué archivo marca el ritmo. Usa un fragmento de baile como referencia de movimiento y ajusta el corte para que el pie toque el suelo en el tiempo fuerte. Escucha cada transición.'],
  },
  {
    ids: ['07', '10', '37'],
    en: ['How can I animate a product photo and keep the label readable?', 'Choose a photo where you can read the lettering. If you change the angle, compare the new view with the original first. Set the approved view as the start image on a compatible model. Ask for one slow camera move. Check the label at the start, halfway through and at the end.'],
    fr: ['Comment animer une photo de produit en gardant une étiquette lisible ?', 'Choisissez une photo sur laquelle le texte se lit bien. Si vous changez d’angle, comparez la nouvelle vue à la photo d’origine. Utilisez la vue retenue comme image de départ sur un modèle compatible. Demandez un seul mouvement lent de caméra. Vérifiez l’étiquette au début, au milieu et à la fin du plan.'],
    es: ['¿Cómo animo una foto de producto sin perder la legibilidad de la etiqueta?', 'Elige una foto en la que puedas leer las letras. Si cambias el ángulo, compara primero la vista nueva con la original. Usa la vista elegida como imagen inicial en un modelo compatible. Pide un solo movimiento lento de cámara. Revisa la etiqueta al principio, a mitad y al final del plano.'],
  },
];

export function academyQuestions(locale: AppLocale, lessons: AcademyLesson[]) {
  const available = new Map(lessons.map(lesson => [lesson.id, lesson]));
  return questions.flatMap(item => {
    const path = item.ids.flatMap(id => available.get(id) ?? []);
    if (path.length !== item.ids.length) return [];
    const [question, answer] = item[locale];
    return [{ question, answer, path }];
  });
}
