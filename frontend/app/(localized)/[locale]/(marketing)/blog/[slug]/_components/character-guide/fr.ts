import type { GuideCopy } from './en';

export const fr: GuideCopy = {
  accent: 'personnages IA cohérents',
  create: 'Créer mon personnage',
  choose: 'Comparer les modèles',
  library: 'Mes personnages',
  nav: [
    'Portrait',
    'Tenues',
    'Changer de modèle',
    'Comparatif',
    'Plan suivant',
    'Autres films',
    'Retouche',
    'Raccords',
  ],
  hero: ['Portrait original', 'Sur le plateau', 'Dans l’avion'],
  intro:
    'Cachez la casquette rouge de Sol avec votre pouce. Vous le reconnaissez encore ? On a donné le même portrait à HappyWan et à Seedance. Même quand la veste ou le décor change, on revient à cette photo pour vérifier le visage.',
  portrait: 'Choisissez un portrait qui vous servira longtemps',
  steps: [
    'Dans **Character Studio**, ouvrez **Identité**. Ajoutez une photo ou un dessin que vous avez le droit d’utiliser. Vous partez d’une idée ? Choisissez **Explorer → Partir de zéro**.',
    'Sélectionnez **Portrait**. Éclairez suffisamment le visage pour distinguer les deux yeux, la mâchoire et la naissance des cheveux. Évitez les mains devant le visage. Vérifiez le prix puis cliquez sur **Générer le personnage**.',
    'Dans **Mes images**, cliquez sur **Garder ce personnage**, donnez-lui un nom et enregistrez. Vous le retrouverez dans **Mes personnages**.',
  ],
  saved:
    'Le personnage a disparu ? « Enregistrer dans Mes médias » conserve la photo. Revenez dans Mes images et cliquez sur « Garder ce personnage » pour pouvoir le réutiliser.',
  extendMode: 'Prolonger',
  screenNote: 'Captures de l’interface en anglais.',
  screens: ['Explorer', 'Personnage enregistré'],
  academy: 'Voir les étapes à l’écran',
  prompts: ['Portrait', 'Nouvelle pose', 'La banque · prompt adapté', 'Plan suivant', 'Pop-corn · prompt adapté'],
  portraitPrompt:
    'Crée le portrait d’une projectionniste adulte qui travaille aux séances de minuit. Cheveux courts, noirs et bouclés, un sourcil plus haut que l’autre, petit sourire en coin. Cadre-la à la taille, face à nous, en lumière naturelle et douce, devant un mur uni. Laisse voir ses deux oreilles et le col de sa chemise de travail.',
  looks: 'Changer de tenue et de pose en gardant le même visage',
  outfit: 'Commencez par les vêtements',
  clothes: [
    'Dans **Mes personnages**, ouvrez le personnage d’origine et choisissez **Nouveau look**. Ajoutez une **Référence de tenue**. Si quelqu’un d’autre porte la veste, précisez ce que vous voulez en reprendre. Pour ce premier essai, gardez la pose et la lumière du portrait.',
    'Vérifiez le prix, générez la tenue et comparez les yeux et le menton avec le portrait. Ça vous plaît ? Cliquez sur **Enregistrer le look**. Pour la tenue suivante, repartez de l’identité d’origine. Un petit écart sur le visage se transmet vite à toute la garde-robe.',
  ],
  sheet: 'Passez ensuite au profil',
  views: [
    'Choisissez **Planche personnage** pour obtenir quatre vues en pied. Ajoutez les gros plans pour comparer le visage sous les mêmes angles. Avant de retenir un profil, regardez la forme du nez et du menton sur la vue de face.',
    'Pour trois poses, ouvrez **Image** et choisissez un modèle qui accepte une image de référence. Pour chaque essai, joignez le même look et changez seulement le geste. Vous avez une planche ? Recadrez la vue qui se rapproche le plus du prochain plan.',
  ],
  sheetCaption: 'Autre exemple · Quatre vues en pied et quatre portraits',
  sheetLink: 'Préparer une fiche personnage',
  image: 'Essayer dans Image',
  posePrompt:
    'Prends le visage sur le premier portrait et la veste bordeaux à liseré doré sur la deuxième photo. Conserve les boucles et le décalage entre les sourcils. De profil, elle se penche au-dessus du comptoir pour glisser un billet sous la vitre. Sa main reste sous le visage.',
  transfer: 'Retrouver son personnage dans un autre modèle',
  casting: 'Vous et moi, on connaît Sol. Le modèle suivant a besoin de son portrait.',
  source:
    'Pour le plan sur le plateau, on a donné à **HappyWan** la photo du haut de la page et six secondes de voix. Pour la banque, on a repris ces deux fichiers dans **Seedance 2.6** et ajouté trois images pour guider l’action. Écoutez les deux prises. Même avec le même extrait, le jeu change.',
  voice: 'Voix originale · 6 s',
  watch: 'Voir le prompt et les références',
  tryPortrait: 'Essayer avec mon portrait',
  refs: 'Les trois images ajoutées pour la scène de la banque',
  actions: ['La glissade', 'Le regard', 'Le changement de hauteur'],
  directing: [
    [
      'Joignez le portrait',
      'Dans **Créer → Vidéo**, choisissez le modèle sous le champ Prompt. Ouvrez **Références → Images**. Ajoutez le portrait en premier depuis votre appareil ou vos médias. Vérifiez la miniature.',
    ],
    [
      'Donnez un rôle à chaque fichier',
      'Joignez les trois images de scène séparément, dans le bon ordre. Si le modèle accepte l’audio, ajoutez un extrait autorisé et dites à quel personnage appartient la voix.',
    ],
    [
      'Laissez la caméra libre',
      'Ici, laissez vides les images de début et de fin. On voulait ouvrir sur le sac qui glisse. Le portrait sert à choisir l’acteur. Commencer un braquage sur une photo d’identité, ce serait un drôle de choix.',
    ],
  ],
  bankPrompt:
    'Reprends sur l’image 1 le visage du réalisateur, sa barbe de trois jours, sa casquette rouge à l’envers et sa veste bleue. L’audio 1 guide uniquement sa voix. Utilise les images 2 à 4 pour la glissade, le face-à-face et le changement de hauteur. Ouvre sur le sac qui glisse. Garde le réalisateur à gauche et le braqueur à droite. Fais dire deux fois au braqueur « Who are you talking to? » en anglais. D’abord, il soupçonne le réalisateur de porter un micro. La deuxième fois, il craint qu’il se soit cogné la tête.',
  dialogue:
    '« À qui tu parles ? » La même question revient deux fois. Écoutez ce qui change dans la voix du braqueur quand le soupçon fait place à l’inquiétude.',
  checks:
    'Vérifiez la durée, le cadrage, le son et le prix avant de lancer la vidéo. Ouvrez la prise dans Activité. Repassez le moment où Sol se tourne vers l’autre acteur. C’est là qu’on voit le mieux son profil.',
  pick: 'Quel modèle choisir pour ce plan ?',
  recommendations: [
    'Pour un présentateur qui revient face caméra, on commencerait avec **HappyWan** et un portrait. Si un deuxième acteur entre en scène et que la caméra doit se placer à un endroit précis, on choisirait **Seedance 2.6** avec quelques images de mise en scène.',
    'Vous passez à **Kling 4.5 Preview** ? Dans Image, utilisez le portrait pour installer le personnage dans le nouveau décor. Vérifiez son visage et enregistrez le résultat. Donnez cette image à Kling comme première image et décrivez le mouvement.',
  ],
  filters: ['Tous les modèles', 'Portrait', 'Portrait + voix', 'Image de début'],
  columns: ['Modèle', 'Quoi lui donner', 'Durée', 'Dans Créer'],
  modes: ['Références', 'Image vers vidéo'],
  try: 'Essayer',
  all: 'Tous les modèles',
  uses: {
    happywan:
      'Le portrait et la voix du présentateur. Donnez-lui sa nouvelle réplique et précisez que l’extrait sert seulement à retrouver son timbre.',
    seedance:
      'Un portrait par personnage qui parle. Attribuez les répliques par nom et joignez les images du décor séparément.',
    wan: 'Un portrait et une photo du manteau. Précisez quelle image fournit le visage et laquelle donne la tenue.',
    prime:
      'Une personne et la photo du produit. Indiquez quelle main le tient et quand tourner l’étiquette vers la caméra.',
    kling:
      'Un portrait pour l’identité et, si besoin, une image de début pour le cadre. Gardez le sens du déplacement au changement d’angle.',
    preview:
      'Une première image où le visage et la tenue sont déjà justes. Ajoutez une image de fin pour imposer la pose finale. Pas de portrait séparé dans ce mode.',
    previous:
      'Une image validée de la scène. Décrivez le mouvement qui mène de la pose de départ à l’expression finale.',
    minimax:
      'Un portrait et une image de début. En gros plan, ajoutez un extrait de voix propre et commencez par un geste discret.',
  },
  note: 'Vérifié le 2 janvier 2027 pour les modes indiqués. « Portrait + voix » accepte un extrait audio séparé. Durées par clip. Vérifiez le prix dans Créer.',
  duo: 'Et quand ils sont deux ?',
  partners:
    'Pour **Every Floor**, on a donné une image pour Sol, une pour Nova, une pour la ville et une pour la voiture. Quand le cadre se remplit, donnez à chacun quelque chose à faire. Nova conduit. Sol cherche sa ceinture. Le modèle sait alors à qui appartiennent les mains sur le volant.',
  cuts: 'Avec Seedance 2.6 ou Kling 4.5 Preview, demander plusieurs plans dans un seul prompt peut aider à garder les mêmes visages d’un plan à l’autre.',
  roles: ['Sol · résultat', 'Nova · conductrice', 'Décor', 'Véhicule'],
  duoNote:
    'Le portrait de Sol, en haut de page, était la première référence. Le gros plan dans le taxi est le résultat. Les images 2 à 4 sont les autres références.',
  attach: 'Ajouter des références',
  keep: 'Quelle image garderiez-vous ?',
  snow: 'Imaginez que le prochain plan soit un gros plan sur la plage. Quelle image de **Stay With the Bag** choisiriez-vous pour garder la bonne quantité de neige sur la casquette de Sol ? Essayez les quatre vignettes. On garderait le portrait d’origine pour le visage et une image de cette prise pour l’état des vêtements.',
  tips: [
    'Visage net, veste encore sèche. Parfait pour un autre angle dans l’avion. Trop tôt pour la neige.',
    'Utile pour passer d’un décor à l’autre. Pour l’identité, choisissez une autre image. On distingue à peine le visage.',
    'Un bon raccord sur la pente. Vérifiez où Sol pose les mains sur le sac et dans quel sens il glisse.',
    'Notre choix pour la plage. Reprenez la veste mouillée et la neige sur la casquette. Joignez le portrait d’origine à part pour le visage.',
  ],
  reuse: [
    [
      'Un autre angle',
      'Arrêtez la vidéo sur une image nette. Exportez-la sans les commandes du lecteur. Dans **Références → Images**, ajoutez d’abord le portrait, puis cette image. Précisez les détails à reprendre.',
    ],
    [
      'La seconde suivante',
      'Pour repartir du même cadre, placez l’image au début. Avec un look enregistré, ouvrez **Médias → Personnages**, puis **Animer cette image → Image de début → Ajouter**.',
    ],
    [
      'Avec Milo',
      'Dans Studio, mettez la vidéo en pause sur une image nette. Si l’option est disponible, joignez cette image au brouillon. Demandez à Milo de garder la veste mouillée. Retrouvez les références dans le devis avant de valider.',
    ],
  ],
  nextPrompt:
    'L’image 1 donne le visage de Sol. Reprends la veste mouillée, la casquette et la plaque de neige de l’image 2. Place la caméra au ras du sable, face à lui. Il aperçoit un crabe sur le sac, s’arrête de parler et baisse les yeux. Un peu de neige tombe de sa casquette quand il penche la tête.',
  again: 'Retrouver Sol la semaine suivante',
  close:
    'Gardez aussi un gros plan bien éclairé. Pour ces trois tournages avec HappyWan, on a utilisé un deuxième portrait de Sol. On changeait de pièce, de lumière et d’accessoires, mais on repartait toujours du même fichier. Faites défiler les prises et comparez son visage quand il s’approche.',
  shared: 'Un gros plan · trois tournages',
  films: [
    'Précisez comment la flamme éclaire le visage. Avec un portrait en lumière neutre, vous pouvez changer l’éclairage sans refaire une référence pour chaque décor.',
    'On a gardé le gros plan et repris quelques secondes de la voix du présentateur dans The Small. Une autre image donnait le décor. C’est pratique pour retrouver son présentateur sans reconstruire la pièce de la semaine dernière.',
    'Donnez au décor sa propre référence et précisez où va le comédien. Vérifiez son visage quand il revient vers l’objectif. Gardez une copie de la prise avant toute retouche.',
  ],
  repair: 'Quand il n’y a que cinq secondes à reprendre',
  edit: 'La prise vous plaît, mais la tenue change pendant cinq secondes. Isolez ce passage en gardant si possible quelques images de marge de chaque côté. Dans **HappyWan → Modifier**, joignez l’extrait sous **Vidéo à modifier**. Dites ce qui change et ce qui reste. Au montage, alignez le geste avant de remplacer le passage. Écoutez les deux raccords.',
  tub: 'Changer de costume en pleine scène',
  popcorn: [
    'On a pris les cinq premières secondes dans la cuisine et une photo du seau de pop-corn. La vidéo donnait déjà le visage. On n’a donc pas ajouté de portrait. À 24 images par seconde, il manquait trois images au résultat. Pensez à vérifier la fin avant de raccorder.',
    'À 1,65 seconde, observez la bouche quand le seau monte. Vérifiez ensuite les doigts quand il le repose. Si les mains glissent, précisez le geste. Où repose le poids du seau ? Quand la main le lâche-t-elle ?',
  ],
  modify: 'Modifier un extrait',
  extend: 'Prolonger une vidéo',
  tubPrompt:
    'Conserve le visage, le rythme de la parole, la trajectoire de la caméra et la cuisine de la vidéo. Habille-le en ouvreur de cinéma avec un uniforme bordeaux et un calot assorti. Utilise la photo uniquement pour le seau de pop-corn. Il soutient le fond, lève le seau près du visage puis le repose juste à temps pour claquer des doigts.',
  stunt: 'Et si on gardait la cascade en donnant le rôle à un gorille ?',
  gorilla:
    'On a confié à HappyWan Modifier la poursuite d’origine et le portrait du gorille. Regardez la réception, la course et le moment où les mains touchent les portes. Pour la suite, on a choisi **Prolonger**, joint la prise du gorille et demandé sept secondes supplémentaires. On a précisé la position des mains et demandé à voir l’autre côté des portes. On a ensuite raccordé les deux extraits au montage.',
  recast: 'Quand passer par Recast ?',
  why: 'Dans Mes personnages, sélectionnez le portrait ou la tenue à utiliser dans Recast. Le modèle est choisi automatiquement selon la façon dont vous souhaitez reprendre le jeu du comédien.',
  methods: ['Suivre la prise', 'Nouvelle prise'],
  timing: [
    'Choisissez un seul plan en MP4 ou MOV, de 24 à 60 images par seconde, de 100 Mo maximum. La vidéo fixe le cadre et la durée visée. Un extrait de 12 secondes donne une cible de 12 secondes.',
    'Choisissez un autre cadrage et une durée. La vidéo de référence facultative peut durer 15 secondes maximum. Référence et résultat doivent tenir dans 30 secondes. Un guide de 10 secondes en laisse 20 pour la nouvelle prise.',
  ],
  recastLink: 'Ouvrir Recast',
  methodLink: 'Comparer les méthodes',
  troubleshoot: 'Quand le visage change encore',
  train:
    'Dans un plan large et rapide, vérifiez d’abord la silhouette et la veste. Attendez de bien revoir les yeux avant de décider s’il faut reprendre le visage.',
  end: 'Essayez un dernier plan',
  challenge:
    'Faites tourner votre personnage vers quelqu’un qui se trouve juste hors champ. Si vous le reconnaissez de profil, vous avez une bonne base pour tourner le reste de la scène.',
};
