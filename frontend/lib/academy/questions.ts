import type { AppLocale } from '@/i18n/locales';
import type { AcademyLesson } from './catalog';

export const questionHeadings = { en: 'Common questions', fr: 'Questions fréquentes', es: 'Preguntas frecuentes' };
const questions = [
  {
    anchor: 'answer-first-frame',
    ids: ['10', '12'],
    en: ['How do I make a video start on my photo?', 'In References, add your photo to Start image or First frame. A reference image can guide the subject and lighting while leaving the opening frame up to the model.'],
    fr: ['Comment faire commencer une vidéo par ma photo ?', 'Dans Références, placez la photo dans Start image ou First frame. Une image de référence peut guider le sujet et la lumière tout en laissant au modèle le choix du premier cadre.'],
    es: ['¿Cómo hago que un video empiece con mi foto?', 'En Referencias, coloca la foto en Start image o First frame. Una imagen de referencia puede guiar el aspecto del sujeto y la luz, pero deja al modelo elegir el primer encuadre.'],
  },
  {
    anchor: 'answer-check-price',
    ids: ['03'],
    en: ['Where can I see the cost of my shot?', 'Choose a model and set the duration, resolution and number of outputs. Check the current total beside Generate. The pricing page lets you compare preset examples.'],
    fr: ['Où voir le prix de mon plan ?', 'Choisissez le modèle, la durée, la résolution et le nombre de résultats. Lisez le total à côté de Générer. La page des tarifs permet de comparer des exemples de réglages.'],
    es: ['¿Dónde puedo ver el precio del plano?', 'Elige el modelo, la duración, la resolución y el número de resultados. Consulta el total junto a Generar. La página de precios permite comparar ejemplos de configuración.'],
  },
  {
    anchor: 'answer-modify-or-extend',
    ids: ['16', '17'],
    en: ['Can I change a clip I already have?', 'Use Modify to change something inside the shot, such as the color of a wall. Use Extend to add action after the last frame. Attach the clip in the field that appears when you choose the mode.'],
    fr: ['Puis-je retravailler un clip existant ?', 'Utilisez Modifier pour changer un détail du plan, par exemple la couleur du mur. Pour ajouter une action après la dernière image, choisissez Prolonger. Joignez le clip dans le champ qui apparaît après avoir choisi le mode.'],
    es: ['¿Puedo cambiar un clip que ya tengo?', 'Usa Modificar para cambiar un detalle del plano, como el color de una pared. Para añadir una acción tras el último fotograma, elige Extender. Adjunta el video en el campo que aparece al elegir el modo.'],
  },
  {
    anchor: 'answer-use-prompt',
    ids: ['31'],
    en: ['Does applying a prompt from Milo start the video?', 'Use prompt puts Milo’s suggestion into your draft. You can edit it, check the settings and read the quoted cost before you start the video.'],
    fr: ['Appliquer le prompt de Milo lance-t-il la vidéo ?', 'Le bouton Utiliser le prompt place la suggestion dans votre brouillon. Vous pouvez la modifier, vérifier les réglages et consulter le prix avant de lancer la vidéo.'],
    es: ['¿Aplicar el prompt de Milo inicia el video?', 'Usar prompt coloca la sugerencia de Milo en el borrador. Puedes editarla, comprobar los ajustes y consultar el precio antes de iniciar el video.'],
  },
  {
    anchor: 'answer-idea-with-milo',
    ids: ['32', '31'],
    en: ['Do I need to write a prompt to use Milo?', 'No. In Create, set the duration and aspect ratio, then tell Milo your idea in AI assistant. Milo can write a prompt for your settings. In Studio, you can also ask Milo to plan the story and edit your clips.'],
    fr: ['Faut-il savoir écrire un prompt pour utiliser Milo ?', 'Non. Dans Créer, réglez la durée et le format, puis donnez votre idée à Milo dans Assistant IA. Milo peut écrire le prompt en tenant compte de vos réglages. Dans Studio, vous pouvez aussi lui demander de préparer l’histoire et de monter vos plans.'],
    es: ['¿Tengo que saber escribir prompts para usar Milo?', 'No. En Crear, ajusta la duración y el formato. Cuéntale tu idea a Milo en Asistente de IA. Milo puede escribir el prompt según tus ajustes. En Studio también puedes pedirle que prepare la historia y monte tus clips.'],
  },
  {
    anchor: 'answer-long-video',
    ids: ['48', '33', '16', '35'],
    en: ['How do I make a longer video from several AI clips?', 'In Storyboard Maker, plan the shots with Milo. For a 45-second story, try three 15-second boards. Send each board and its timed prompt to Create and check the video price there. Review each clip, extend any shot that ends early and assemble the clips in Studio.'],
    fr: ['Comment faire une vidéo plus longue avec plusieurs clips IA ?', 'Dans Storyboard Maker, préparez les plans avec Milo. Pour 45 secondes, essayez trois planches de 15 secondes. Envoyez chaque planche et son prompt minuté vers Create et vérifiez le prix de la vidéo. Regardez chaque extrait, prolongez les plans trop courts et assemblez le tout dans Studio.'],
    es: ['¿Cómo hacer un video más largo con varios clips de IA?', 'En Storyboard Maker, prepara los planos con Milo. Para 45 segundos, prueba tres tableros de 15 segundos. Envía cada tablero y su prompt con tiempos a Create y revisa el precio del video. Reproduce cada clip, extiende los planos cortos y une los clips en Studio.'],
  },
  {
    anchor: 'answer-three-minutes',
    ids: ['48', '35'],
    en: ['How many shots do I need for a three-minute YouTube video?', 'Three minutes is 180 seconds. At six usable seconds per shot, allow 30 shots. If you have already edited a minute, divide the remaining 120 seconds by six. You need 20 more shots. Round up for a partial shot and allow for retakes.'],
    fr: ['Combien de plans faut-il pour une vidéo YouTube de trois minutes ?', 'Trois minutes représentent 180 secondes. Avec six secondes utiles par plan, prévoyez 30 plans. Si vous avez déjà monté une minute, divisez les 120 secondes restantes par six. Il manque 20 plans. Arrondissez au plan supérieur et prévoyez une marge pour les reprises.'],
    es: ['¿Cuántos planos necesito para un video de YouTube de tres minutos?', 'Tres minutos son 180 segundos. Si aprovechas seis segundos por plano, necesitas 30 planos. Si ya llevas un minuto montado, divide los 120 segundos que faltan entre seis. Necesitas 20 planos más. Redondea hacia arriba y deja margen para repetir tomas.'],
  },
  {
    anchor: 'answer-product-page',
    ids: ['46', '34', '33'],
    en: ['Can I turn a product page into a video ad?', 'Paste the public link into Studio and tell Milo who the ad is for. Check the facts in his suggested story, then add a photo to show him what the product looks like. If the page needs a login, paste the description instead.'],
    fr: ['Comment transformer une fiche produit en publicité vidéo ?', 'Collez le lien public dans Studio et dites à Milo à qui s’adresse la publicité. Vérifiez les informations du scénario proposé. Joignez une photo pour lui montrer le produit. Si la page exige une connexion, copiez la description dans le message.'],
    es: ['¿Cómo convierto una ficha de producto en un anuncio de video?', 'Pega el enlace público en Studio y dile a Milo a quién va dirigido el anuncio. Verifica los datos del guion que te propone. Añade una foto del producto. Si la página requiere iniciar sesión, pega la descripción en el mensaje.'],
  },
  {
    anchor: 'answer-chorus',
    ids: ['47', '34', '35'],
    en: ['Can I start a music video with just a chorus?', 'Yes. Share a line from your chorus in Studio and ask Milo for two scenes. Pick the idea you like and send a photo if you want to keep the same performer. Milo can write both prompts and help you edit the shots to your song.'],
    fr: ['Puis-je commencer un clip avec seulement un refrain ?', 'Oui. Donnez une phrase du refrain à Milo dans Studio et demandez-lui deux scènes. Gardez l’idée qui vous plaît et ajoutez une photo pour retrouver le même artiste. Milo peut écrire les deux prompts et vous aider à monter les plans sur votre chanson.'],
    es: ['¿Puedo empezar un videoclip solo con el estribillo?', 'Sí. Comparte una frase del estribillo con Milo en Studio y pídele dos escenas. Elige la idea que te guste y añade una foto si quieres mantener al mismo artista. Milo puede escribir los dos prompts y ayudarte a montar los planos al ritmo de tu canción.'],
  },
  {
    anchor: 'answer-trim-clip',
    ids: ['35', '17'],
    en: ['How do I ask Milo to cut one clip in Studio?', 'Pause and select the clip in the timeline. Check the shot number above your message and ask “Cut the first two seconds.” Play across the cut. If you want to change what happens inside the shot, ask to modify it and check the new price.'],
    fr: ['Comment demander à Milo de couper un plan dans Studio ?', 'Mettez en pause et sélectionnez le plan dans la timeline. Vérifiez son numéro au-dessus du message et dites « Coupe les deux premières secondes. » Relisez le raccord. Pour changer le contenu du plan, demandez une modification et vérifiez le nouveau prix.'],
    es: ['¿Cómo pido a Milo que recorte un plano en Studio?', 'Pausa y selecciona el plano en la línea de tiempo. Comprueba el número sobre el mensaje y di «Corta los dos primeros segundos». Reproduce el corte. Si quieres cambiar el contenido del plano, pide una modificación y revisa el nuevo precio.'],
  },
  {
    anchor: 'answer-same-character',
    ids: ['23', '24', '34'],
    en: ['How do I keep the same character across scenes?', 'Save the character in Character Studio. In Media, open Characters and choose the same look for the next shot. When you brief Milo, identify the portrait as the casting reference. Check the face, hairline and clothing at the cut. The model can still change details when the character turns.'],
    fr: ['Comment garder le même personnage dans plusieurs scènes ?', 'Enregistrez le personnage dans Character Studio. Dans Médias, ouvrez Personnages et choisissez la même apparence pour le plan suivant. Indiquez à Milo quel portrait sert de référence pour le casting. Au raccord, vérifiez le visage, la ligne des cheveux et les vêtements. Un détail peut changer quand le personnage se tourne.'],
    es: ['¿Cómo mantengo el mismo personaje en varias escenas?', 'Guarda el personaje en Character Studio. En Medios, abre Personajes y elige el mismo aspecto para el siguiente plano. Indica a Milo qué retrato sirve de referencia para el reparto. Al pasar de un plano a otro, comprueba la cara, la línea del pelo y la ropa. Algún detalle puede cambiar cuando el personaje gira.'],
  },
  {
    anchor: 'answer-voiceover',
    ids: ['27', '33', '35', '22'],
    en: ['How can I turn a script into a video without filming myself?', 'Start with Voice over. Listen to the recording of your script and mark the pauses. Give Milo one visual action per passage and ask for a timed storyboard. Arrange the finished shots on the Studio timeline. Once the edit is final, create subtitles and check the first spoken word.'],
    fr: ['Comment passer d’un texte à une vidéo sans me filmer ?', 'Commencez par la voix off. Écoutez la version enregistrée de votre texte et repérez les pauses. Donnez à Milo une action visuelle par passage et demandez un storyboard minuté. Montez les plans terminés dans Studio. Une fois le montage fixé, créez les sous-titres et vérifiez le premier mot prononcé.'],
    es: ['¿Cómo convierto un guion en un video sin grabarme?', 'Empieza por la voz en off. Escucha la grabación del guion y marca las pausas. Propón a Milo una acción visual por fragmento y pídele un guion gráfico con tiempos. Ordena los planos en la línea de tiempo de Studio. Cuando el montaje esté listo, crea los subtítulos y comprueba la primera palabra que se oye.'],
  },
  {
    anchor: 'answer-music-timing',
    ids: ['47', '30', '25', '35'],
    en: ['How do I cut a music video to the beat of my song?', 'In Studio, share the chorus or a line of lyrics and ask Milo for scene ideas. If you have an artist photo, attach it. When your clips are ready, put them over the song and listen to where the beat falls. Select a clip and ask Milo to shorten it until the next shot starts on the beat.'],
    fr: ['Comment monter un clip au rythme de ma chanson ?', 'Dans Studio, partagez le refrain ou une ligne de paroles et demandez à Milo des idées de scènes. Joignez une photo de l’artiste si vous en avez une. Une fois les plans prêts, montez-les sur la musique et écoutez où tombe le temps fort. Sélectionnez un plan et demandez à Milo de le raccourcir pour faire démarrer le suivant sur le temps.'],
    es: ['¿Cómo monto un videoclip al ritmo de mi canción?', 'En Studio, comparte el estribillo o una frase de la letra y pide ideas de escenas a Milo. Adjunta una foto del artista si la tienes. Coloca los clips sobre la canción y escucha dónde cae el acento. Selecciona un plano y pide a Milo que lo acorte para que el siguiente empiece a tiempo.'],
  },
  {
    anchor: 'answer-product-label',
    ids: ['07', '10', '37'],
    en: ['How can I animate a product photo and keep the label readable?', 'Choose a photo where you can read the lettering. If you change the angle, compare the new view with the original first. Set the approved view as the start image. Ask for one slow camera move. Check the label at the start, halfway through and at the end.'],
    fr: ['Comment animer une photo de produit en gardant une étiquette lisible ?', 'Choisissez une photo sur laquelle le texte se lit bien. Si vous changez d’angle, comparez la nouvelle vue à la photo d’origine. Utilisez la vue retenue comme image de départ. Demandez un seul mouvement lent de caméra. Vérifiez l’étiquette au début, au milieu et à la fin du plan.'],
    es: ['¿Cómo animo una foto de producto sin perder la legibilidad de la etiqueta?', 'Elige una foto en la que puedas leer las letras. Si cambias el ángulo, compara primero la vista nueva con la original. Usa la vista elegida como imagen inicial. Pide un solo movimiento lento de cámara. Revisa la etiqueta al principio, a mitad y al final del plano.'],
  },
  {
    anchor: 'answer-top-up',
    ids: ['41', '42', '44'],
    en: ['How can I top up and check my balance?', 'Open Billing, select the amount and review the total before paying. After you return, check the top-up in your wallet activity. You can also find the payment document in Billing.'],
    fr: ['Comment recharger mon portefeuille et vérifier mon solde ?', 'Ouvrez Facturation, choisissez le montant et vérifiez le total avant de payer. Au retour, retrouvez la recharge dans l’activité du portefeuille. Vous pouvez aussi retrouver le justificatif dans Facturation.'],
    es: ['¿Cómo recargo mi cuenta y compruebo el saldo?', 'Abre Facturación, elige el monto y revisa el total antes de pagar. Al volver, comprueba la recarga en los movimientos de la billetera. Busca el comprobante en Facturación.'],
  },
  {
    anchor: 'answer-milo-credits',
    ids: ['43', '03'],
    en: ['Can I use my Milo credits to pay for a video?', 'Milo credits cover assistance in Standard and Max. Each media generation has its own price, paid from your wallet. Check the quote before confirming the video.'],
    fr: ['Mes crédits Milo peuvent-ils payer une vidéo ?', 'Les crédits Milo couvrent l’assistance en modes Standard et Max. Chaque génération de média a son prix, payé depuis votre portefeuille. Vérifiez le montant avant de confirmer la vidéo.'],
    es: ['¿Puedo pagar un video con mis créditos de Milo?', 'Los créditos de Milo cubren la asistencia en Standard y Max. Cada generación de medios tiene un precio propio que se paga con el saldo de tu billetera. Revisa el monto antes de confirmar el video.'],
  },
  {
    anchor: 'answer-pending-payment',
    ids: ['45', '42'],
    en: ['I paid but my credits are missing. Should I pay again?', 'Check the first payment in Billing before you try again. Refresh its status and look for the matching top-up in your wallet. If it is still missing, contact support with the payment reference.'],
    fr: ['J’ai payé et mes crédits n’apparaissent pas. Dois-je payer à nouveau ?', 'Vérifiez le premier paiement dans Facturation avant tout nouvel essai. Actualisez son état puis recherchez la recharge dans le portefeuille. Si elle reste introuvable, contactez l’assistance avec la référence du paiement.'],
    es: ['He pagado y no aparecen los créditos. ¿Debo pagar otra vez?', 'Comprueba el primer pago en Facturación antes de volver a intentarlo. Actualiza su estado y busca la recarga en la billetera. Si sigue sin aparecer, contacta con soporte con la referencia del pago.'],
  },
];

export function academyQuestions(locale: AppLocale, lessons: AcademyLesson[]) {
  const available = new Map(lessons.map(lesson => [lesson.id, lesson]));
  return questions.flatMap(item => {
    const path = item.ids.flatMap(id => available.get(id) ?? []);
    if (path.length !== item.ids.length) return [];
    const [question, answer] = item[locale];
    return [{ anchor: item.anchor, question, answer, path }];
  });
}
