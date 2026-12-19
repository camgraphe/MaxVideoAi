import { ChevronDown } from 'lucide-react';
import type { AppLocale } from '@/i18n/locales';
import { Link } from '@/i18n/navigation';
import type { AcademyLesson } from '@/lib/academy/catalog';

const titles = { en: 'Common questions', fr: 'Questions fréquentes', es: 'Preguntas frecuentes' };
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
];

export function CommonQuestions({ locale, lessons }: { locale: AppLocale; lessons: AcademyLesson[] }) {
  const available = questions.filter(question => question.ids.every(id => lessons.some(item => item.id === id)));
  if (!available.length) return null;
  return (
    <section className="academy-questions">
      <h2>{titles[locale]}</h2>
      <div>
        {available.map(item => (
          <details key={item.ids[0]}>
            <summary>{item[locale][0]}<ChevronDown size={18} aria-hidden /></summary>
            <p>{item[locale][1]}</p>
            <ul>{lessons.filter(lesson => item.ids.includes(lesson.id)).map(lesson => (
              <li key={lesson.id}>
                <Link prefetch={false} currentLocale={locale} href={{ pathname: '/academy/[slug]', params: { slug: lesson.slug } }}>
                  {lesson.title}
                </Link>
              </li>
            ))}</ul>
          </details>
        ))}
      </div>
    </section>
  );
}
