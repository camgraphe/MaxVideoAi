import type { AppLocale } from '@/i18n/locales';

type ModeCopy = {
  title: string;
  summary: string;
  action: string;
  headings: [string, string, string];
  rows: [string, string, string, string][];
  common: string;
  media: string;
  usage: string;
};

export const miloModes: Record<AppLocale, ModeCopy> = {
  fr: {
    title: 'Quel mode de Milo choisir ?',
    summary: 'Pour une pub UGC à partir de votre photo, que demander à Milo ?',
    action: 'Comparer les trois modes',
    headings: ['Prompts et outils', 'Scénario et plans', 'Direction détaillée'],
    rows: [
      ['Besoin', 'Trouver une idée, écrire un prompt.', 'Découper une idée en plans.', 'Travailler le rythme et les raccords.'],
      ['Pour la pub', '« Propose trois accroches avec ma photo. »', '« Écris la voix off et prévois quatre plans. »', '« Propose deux débuts avec le même geste au raccord. »'],
      ['Pour corriger', 'Réécrire une phrase.', 'Revoir le plan 2 et garder la suite.', 'Recaler les coupes sur la voix à durée égale.'],
      ['Crédits Milo', 'Inclus, sans décompte.', 'Inclus, puis achetés si activés.', 'Solde partagé avec Standard. Coût variable.'],
    ],
    common: 'Les trois modes aident à choisir un outil et peuvent partir d’une photo compatible. Ces exemples vous guident dans le choix du mode.',
    media: 'La génération de médias a son propre devis à confirmer. Si une analyse audio ou vidéo payante est proposée, son prix est indiqué avant validation.',
    usage: 'Standard et Max utilisent le même solde dans les générateurs et dans Studio.',
  },
  en: {
    title: 'Which Milo mode should I use?',
    summary: 'Take a UGC ad based on one product photo.',
    action: 'Compare the three modes',
    headings: ['Prompts and tools', 'Script and shots', 'Detailed direction'],
    rows: [
      ['Best for', 'Finding an idea or refining a prompt.', 'Turning a brief into a storyboard.', 'Coordinating shots, voice and timing.'],
      ['For the ad', '“Suggest three hooks based on my photo.”', '“Write the script and break the demo into four shots.”', '“Compare two openings and match the hand movement across the cut.”'],
      ['For a change', 'Reword one line.', 'Rework a shot and keep the rest.', 'Adjust the pace while preserving continuity and the target length.'],
      ['Milo credits', 'Included. No assistance credits used.', 'Included first, then purchased if enabled.', 'Same balance as Standard. Cost varies by request.'],
    ],
    common: 'All three modes can use a supported photo and help you choose a tool. These examples show when each mode is a good fit.',
    media: 'Media generation has a separate quote to confirm. If paid audio or video analysis is offered, you see its price before confirming.',
    usage: 'Standard and Max share one balance across the generators and Studio.',
  },
  es: {
    title: '¿Qué modo de Milo me conviene?',
    summary: 'Imagina un anuncio UGC a partir de una foto de tu producto.',
    action: 'Comparar los tres modos',
    headings: ['Prompts y herramientas', 'Guion y planos', 'Dirección detallada'],
    rows: [
      ['Objetivo', 'Encontrar una idea o mejorar un prompt.', 'Convertir tu idea en un storyboard.', 'Coordinar planos, voz y ritmo.'],
      ['Para el anuncio', '«Propón tres ganchos con mi foto».', '«Escribe el guion y divide la demo en cuatro planos».', '«Compara dos inicios y mantén el gesto de la mano al cambiar de plano».'],
      ['Para corregir', 'Reescribir una frase.', 'Cambiar un plano y mantener el resto.', 'Ajustar el ritmo sin perder la continuidad ni la duración prevista.'],
      ['Créditos Milo', 'Asistencia incluida, sin gastar créditos.', 'Incluidos y después los de pago si se activan.', 'Mismo saldo que Standard. El coste depende de la petición.'],
    ],
    common: 'Los tres modos pueden usar una foto compatible y ayudarte a elegir una herramienta. Estos ejemplos te orientan para elegir un modo.',
    media: 'La generación de medios requiere un presupuesto aparte que tú confirmas. Si se ofrece un análisis de pago de audio o vídeo, verás su precio antes de confirmar.',
    usage: 'Standard y Max comparten saldo en los generadores y en Studio.',
  },
};
