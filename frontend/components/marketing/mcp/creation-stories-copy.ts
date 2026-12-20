import type { AppLocale } from '@/i18n/locales';

type Pair = readonly [string, string];

type StoryCopy = {
  title: string;
  end: string;
  body: string;
  choices: Pair;
  variants: string;
  play: string;
  make: string;
  copy: string;
  copied: string;
  close: string;
  promptLabel: string;
  prompt: Pair;
  sourceNote: string;
  foot: string;
  shot: string;
  refs: string;
  refNames: readonly [string, string, string];
  connect: string;
  go: string;
  bridge: string;
  bridgeLink: string;
};

const copy: Record<AppLocale, StoryCopy> = {
  en: {
    bridge: "See how the same three MaxVideoAI clips became two edits in Codex. Editing tools depend on your assistant.",
    bridgeLink: "Compare the openings",
    copied: "Copied",
    close: "Close",
    title: "One film,",
    end: "two openings.",
    connect: "Codex guide",
    refNames: [
      "A scooter overtakes a sports car",
      "Skateboarder above the bowl",
      "A folded fox escapes a portrait"
    ],
    go: "Set up Codex",
    body: "Pick a direction to see how we edited the film in Codex. Both cuts use the same MaxVideoAI footage, so the second edit used no extra generation credits.",
    choices: [
      "Show me the drivers first.",
      "Start in the middle of the race."
    ],
    variants: "Choose a direction to play that edit",
    make: "See the prompt",
    copy: "Copy prompt",
    foot: "Original films and prompts",
    refs: "references",
    play: "Play the edit",
    shot: "View film and prompt",
    sourceNote: "The clips were generated in MaxVideoAI. We cut them locally in Codex using FFmpeg and the original audio.",
    promptLabel: "Try this with your own footage",
    prompt: [
      "Cut these three files into a 10-second film. Open on the rider’s glance. Match the bubble to the starting light, then the scooter wheel to the skateboard. Cut from the jump to the portrait and finish on the paper fox. Keep the original sound with short audio crossfades. Export a 16:9 MP4. Use only these files and do not generate new media.",
      "Cut an 8-second film from the three attached clips. Start in the middle of the race, low to the track. Match the scooter wheel to the skateboard, then the red board to the paper fox. Keep the original sound with short audio crossfades. Export a 16:9 MP4. Use only these files and do not generate new media."
    ]
  },
  fr: {
    bridge: "Comparez deux montages réalisés dans Codex à partir des mêmes prises MaxVideoAI. Les outils de montage dépendent de votre assistant.",
    bridgeLink: "Comparer les deux débuts",
    copied: "Consigne copiée",
    close: "Fermer",
    title: "Un film,",
    end: "deux départs.",
    connect: "Guide Codex",
    refNames: [
      "Un scooter double une voiture de course",
      "Le skateur au-dessus du bowl",
      "Un renard de papier sort du portrait"
    ],
    go: "Configurer Codex",
    body: "Choisissez une consigne pour voir le montage réalisé dans Codex. Les deux versions réutilisent les mêmes prises MaxVideoAI, sans frais de génération supplémentaires.",
    choices: [
      "Montre-moi les pilotes d’abord.",
      "Commence en pleine course."
    ],
    variants: "Choisissez la consigne pour lire le montage correspondant",
    make: "Voir la consigne",
    copy: "Copier la consigne",
    foot: "Films et prompts d’origine",
    refs: "références",
    play: "Lire le montage",
    shot: "Voir le film et le prompt",
    sourceNote: "Les clips ont été générés dans MaxVideoAI. Nous les avons montés localement dans Codex avec FFmpeg et le son des prises.",
    promptLabel: "À essayer avec vos propres fichiers",
    prompt: [
      "Monte les trois fichiers joints en un film de 10 secondes. Commence par le regard de la pilote. Raccorde la bulle au feu de départ, puis la roue du scooter aux roues du skate. Coupe en plein saut vers le portrait et termine sur le renard de papier. Conserve les sons des prises et atténue les transitions. Exporte un MP4 en 16:9. Utilise uniquement ces fichiers, sans nouvelle génération.",
      "Avec les trois vidéos jointes, fais un montage de 8 secondes. Ouvre en pleine course, au ras de la piste. Raccorde la roue du scooter au skate et la planche rouge au renard de papier. Conserve les sons des prises et atténue les transitions. Exporte un MP4 en 16:9. Utilise uniquement ces fichiers, sans nouvelle génération."
    ]
  },
  es: {
    bridge: "Compara dos montajes realizados en Codex con los mismos clips de MaxVideoAI. Las herramientas de edición dependen de tu asistente.",
    bridgeLink: "Comparar los dos inicios",
    copied: "Instrucción copiada",
    close: "Cerrar",
    title: "Una película,",
    end: "dos inicios.",
    connect: "Guía de Codex",
    refNames: [
      "Una moto adelanta a un coche deportivo",
      "El monopatín en el aire",
      "Un zorro de papel sale del retrato"
    ],
    go: "Configurar Codex",
    body: "Elige una instrucción para ver el montaje realizado en Codex. Las dos versiones reutilizan las mismas tomas de MaxVideoAI, sin gastar más créditos de generación.",
    choices: [
      "Enséñame primero a los pilotos.",
      "Empieza en plena carrera."
    ],
    variants: "Elige una instrucción para reproducir el montaje",
    make: "Ver la instrucción",
    copy: "Copiar instrucción",
    foot: "Vídeos y prompts originales",
    refs: "referencias",
    play: "Reproducir el montaje",
    shot: "Ver el vídeo y el prompt",
    sourceNote: "Los clips se generaron en MaxVideoAI. Los montamos localmente en Codex con FFmpeg y el sonido original.",
    promptLabel: "Pruébalo con tus archivos",
    prompt: [
      "Monta los tres archivos adjuntos en un vídeo de 10 segundos. Abre con la mirada de la piloto. Pasa de la burbuja al semáforo de salida y luego de la rueda de la moto al monopatín. Corta en pleno salto hacia el retrato y termina con el zorro de papel. Mantén el sonido original con fundidos breves. Exporta un MP4 en 16:9. Usa solo estos archivos y no generes nada nuevo.",
      "Monta un vídeo de 8 segundos con los tres clips adjuntos. Empieza en plena carrera a ras de pista. Pasa de la rueda de la moto al monopatín y de la tabla roja al zorro de papel. Mantén el sonido original con fundidos breves. Exporta un MP4 en 16:9. Usa solo estos archivos y no generes nada nuevo."
    ]
  }
};

export function getCreationStoriesCopy(locale: AppLocale) {
  return copy[locale];
}

export type { StoryCopy };
