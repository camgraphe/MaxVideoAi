import { getEvergreenExampleFamilyCopy } from './family-overview';
import type { CanonicalExampleModelSlug, LocalizedModelDescriptor } from '@/lib/examples/modelLandingTypes';

function seedanceFaq(starter = {
  question: 'Par quel modèle Seedance commencer pour les exemples et les tests de prompt ?',
  answer:
    'Choisissez Seedance 2.5 pour le mode Draft et les références mixtes. Seedance 2.0 propose aussi la 4K. Fast permet de tester des variantes et Mini de créer des séries.',
}) {
  return [
    {
      question: 'Tous les exemples Seedance de cette page ont-ils été générés avec Seedance 2.5 ?',
      answer:
        'Non. La galerie conserve les libellés exacts des rendus Seedance 2.5, Seedance 2.0, Fast, Mini et des anciens rendus 1.5 Pro afin de comparer le modèle réellement utilisé. Les nouvelles générations 1.5 sont fermées.',
    },
    starter,
    {
      question: 'Quels réglages influencent le plus le prix d’une vidéo Seedance ?',
      answer:
        'La durée, l’audio généré et l’utilisation d’une vidéo source influencent le plus le prix. Gardez ces réglages alignés quand vous comparez les modèles.',
    },
  ];
}

export const FR_SEEDANCE_26 = {
  standard: 'Seedance 2.6 propose le 720p, le 1080p et la 4K.',
  flash: 'Seedance 2.6 Flash propose le 720p et le 1080p.',
  promptPatterns: 'Une boxeuse entre sous les acclamations. Au lieu du gong, le rebond d’une balle de ping-pong. Sa grand-mère est au service. Réservez la découverte du filet au premier rebond.',
  strengthsLimits: 'Avec la gamme 2.6, créez un plan de 4 à 30 secondes en 16:9 ou 9:16, avec ou sans son. Partez d’un texte, animez une image ou fixez aussi la dernière. Combinez des références visuelles et sonores, modifiez un plan ou prolongez-le. Le 480p et le mode brouillon sont indisponibles.',
  flash25Summary: 'Seedance 2.5 Flash propose le 480p et le 720p. La 2.5 standard permet aussi de travailler en mode brouillon.',
  flash25Limits: 'Seedance 2.5 Flash accepte jusqu’à 10 images, 5 vidéos et 5 références audio, y compris le son seul. L’export se fait en MP4 ou MOV.',
  faq: seedanceFaq({
    question: 'Comment tester le temps de réaction avec la gamme 2.6 ?',
    answer: 'Gardez le même prompt, 14 secondes en 16:9 et 1080p avec le son. Comparez le premier rebond, le geste de la grand-mère et le regard de la boxeuse.',
  }),
};

export const FR_SEEDANCE_FLASH_ADDITION = {
  summary: 'Seedance 2.5 Flash crée des plans de 4 à 30 secondes en 480p ou 720p. Pour le 1080p ou le passage du brouillon au rendu final, choisissez la version 2.5 standard.',
  promptPatterns: 'Avec Flash, donnez un rôle clair à chaque référence image, vidéo ou audio. Décrivez l’action dans l’ordre, puis la caméra et le son. Distinguez le clip source pour modifier ou prolonger une vidéo.',
  strengthsLimits: 'Flash accepte jusqu’à 10 images, 5 vidéos et 5 références audio. Vous pouvez fournir uniquement du son et exporter en MP4 ou MOV. Pour le 1080p ou le passage du brouillon au rendu final, utilisez la version 2.5 standard. Pour la 4K, choisissez la 2.0. Comparez les vidéos en entier et leurs devis.',
  faq: [{ question: 'Comment comparer les exemples Seedance 2.5 Flash et standard ?', answer: 'Gardez ensemble le modèle, le prompt et les réglages de chaque clip. Flash produit des scènes de 4 à 30 secondes en 480p ou 720p ; standard 2.5 propose aussi le 1080p et le brouillon natif vers rendu final. Les limites de références diffèrent. Consultez le comparatif standard contre Flash et un nouveau devis avant de recréer une scène.' }],
} satisfies Pick<LocalizedModelDescriptor, 'summary' | 'promptPatterns' | 'strengthsLimits' | 'faq'>;

// Appliqué après validation de la publication et des médias dans la famille Kling.
export const FR_KLING_V4_ADDITION = {
  summary: 'Kling 4.0 produit des scènes de 3 à 30 secondes en 720p, 1080p ou 4K SDR. Réglez la durée de chaque plan, ajoutez des références visuelles ou modifiez une vidéo existante.',
  promptPatterns: 'Avec Kling 4.0, choisissez un prompt unique ou décrivez chaque plan avec sa durée. Donnez un rôle clair à chaque référence et dirigez les dialogues, ambiances et effets dans le prompt. Le découpage multi-plans ne s’applique pas à l’édition vidéo.',
  strengthsLimits: 'Kling 4.0 génère du son pour chaque scène. Vérifiez le rôle de chaque référence et les raccords avant de reprendre les réglages.',
  faq: [{ question: 'Comment comparer Kling 4.0 aux exemples des versions précédentes ?', answer: 'Repérez le modèle, le prompt et les réglages de chaque vidéo. Avec Kling 4.0, conservez la durée et choisissez le 720p, le 1080p ou la 4K SDR. Vérifiez le devis actuel à réglages équivalents avant de générer.' }],
} satisfies Pick<LocalizedModelDescriptor, 'summary' | 'promptPatterns' | 'strengthsLimits' | 'faq'>;

export const FR_KLING_V45_ADDITION = {
  summary: 'Kling 4.5 Preview génère des vidéos sonores de 3 à 45 secondes à partir de texte ou d’une image. Testez le rythme avec un brouillon en 480p, puis finalisez la prise retenue en 1080p.',
  promptPatterns: 'Avec Kling 4.5 Preview, décrivez l’action, les coupes et le son dans un seul prompt. Essayez « Une coursière à vélo dérape sous un rideau métallique qui se ferme. Au claquement du rideau, coupe sur son frère qui rattrape le colis. » Écoutez le claquement pour comparer les prises.',
  strengthsLimits: 'Avec Kling 4.5 Preview, vous pouvez fournir une image de départ et une image de fin. La première fixe le format. La finalisation porte sur tous les plans de la prise. Pour modifier l’action ou le rythme, créez une autre prise.',
  pricingNotes: 'Une vidéo publique en 480p illustre le rendu de Kling 4.5 Preview. Seul un brouillon éligible de votre compte peut être finalisé en 1080p. Visionnez-le sans attendre et confirmez le second devis avant l’heure limite affichée sur la prise. Le 1080p direct évite le coût du brouillon.',
  faq: [{ question: 'Puis-je finaliser un seul plan dans un brouillon de 45 secondes avec Kling 4.5 Preview ?', answer: 'La finalisation porte sur les 45 secondes. Pour choisir une prise différente par plan, générez chaque plan séparément. Vérifiez l’heure limite du brouillon retenu, confirmez le prix du 1080p et contrôlez le rendu. Certains détails peuvent changer.' }],
} satisfies Pick<LocalizedModelDescriptor, 'summary' | 'promptPatterns' | 'strengthsLimits' | 'pricingNotes' | 'faq'>;

export const FR_KLING_V4_FLASH_ADDITION = {
  summary: "Kling 4.0 Flash ajoute des scènes de 3 à 20 secondes en 720p, depuis du texte, une image de départ ou des références visuelles. Sa galerie présente des séquences multi-plans natives avec dialogues.",
  promptPatterns: "Avec Flash, décrivez chaque plan et chaque coupe dans un seul prompt, avec une action claire et une conclusion à la séquence. Dirigez les dialogues et les ambiances dans le même prompt ; il n’existe pas de champs structurés pour la durée de chaque plan.",
  strengthsLimits: "Dans MaxVideoAI, Flash génère en 720p avec audio natif. Ce parcours ne propose ni Modify, ni Extend, ni image de fin, ni interrupteur audio. Les références vidéo guident la création ; elles ne constituent pas un mode d’édition vidéo.",
  faq: [{ question: "Quelles différences entre Kling 4.0 et Flash ?", answer: "Flash produit des clips de 3 à 20 secondes en 720p depuis du texte, une image de départ ou des références, avec des coupes décrites dans le prompt. Kling 4.0 propose aussi le 1080p, jusqu’à 30 secondes, une image de fin facultative, des prompts structurés avec une durée par plan et un mode distinct d’édition vidéo. Conservez le modèle et les réglages d’origine de chaque exemple, puis vérifiez un nouveau devis avant de générer." }],
} satisfies Pick<LocalizedModelDescriptor, 'summary' | 'promptPatterns' | 'strengthsLimits' | 'faq'>;

export const FR_MODEL_DATA: Partial<Record<CanonicalExampleModelSlug, LocalizedModelDescriptor>> = {
  sora: {
    metaTitle: "Exemples historiques Sora | MaxVideoAI",
    metaDescription: "Ces vidéos ont été créées avec Sora. Les nouvelles générations Sora sont fermées. Découvrez Seedance 2.5, MiniMax H3 et Wan 3 pour votre prochaine vidéo.",
    heroTitle: "Exemples historiques Sora",
    subtitle: "Sora 2 et Sora 2 Pro sont archivés. Vous pouvez encore regarder ces vidéos et lire les prompts publics. Sora n’est plus disponible pour créer de nouvelles vidéos.",
    guideTitle: "Les archives de Sora",
    intro: "Ouvrez une vidéo pour retrouver la version de Sora utilisée. Si le prompt et les réglages d’origine sont publics, comparez-les au mouvement que vous voyez à l’écran.",
    sectionTitles: ["Décrypter un prompt Sora", "Les alternatives à Sora 2", "Estimer le prix d’une nouvelle vidéo"],
    promptPatterns: "Regardez le plan deux fois, en suivant d’abord le sujet, puis la caméra. Dans un prompt comme « Une cycliste tourne à gauche. La caméra la suit de profil », le virage décrit la trajectoire de la cycliste et la seconde phrase précise le point de vue.",
    strengthsLimits: "Pour un plan long avec plusieurs références, pensez à Seedance 2.5. MiniMax H3 peut créer le son en même temps que l’image. Pour modifier ou prolonger une vidéo, vérifiez les modes disponibles sur Wan 3.",
    pricingNotes: "Il n’y a plus de tarif de génération pour Sora 2 ou Sora 2 Pro. Choisissez un modèle disponible. Si possible, reprenez la durée et la résolution de la vidéo d’origine, puis vérifiez le devis avant de lancer la création.",
    faq: [
      {
        question: "Peut-on encore générer avec Sora ?",
        answer: "Non. OpenAI avait annoncé l’arrêt de l’API pour le 24 septembre 2026. Vos vidéos MaxVideoAI restent dans votre bibliothèque, où vous pouvez regarder et télécharger les fichiers disponibles.",
      },
      {
        question: "Archives Sora et alternatives",
        answer: "Pour adapter un prompt Sora à Seedance 2.5, MiniMax H3 ou Wan 3, gardez l’action et le cadrage qui vous plaisent. Ajustez les consignes de caméra au modèle choisi. Chaque modèle peut interpréter le même texte différemment.",
      },
    ],
  },
  veo: {
    metaTitle: "Exemples Veo 3.1, prompts et réglages vidéo | MaxVideoAI",
    metaDescription: "Regardez les exemples Veo 3.1 et leurs prompts. Retrouvez les réglages et le tarif actuel estimé, puis partez d’un texte ou d’une image pour votre vidéo.",
    heroTitle: "Exemples Veo 3.1, prompts et réglages vidéo",
    subtitle: "Exemples Veo 3.1 et Gemini Omni Flash 1.1 : prompts, sources et réglages à examiner.",
    intro: "Comparez les exemples Google de Veo 3.1, Fast et Lite avec Gemini Omni Flash 1.1. Ouvrez un résultat pour consulter son prompt et ses réglages, puis adaptez-le dans votre studio.",
    summary: "Veo et Gemini Omni sont des modèles Google distincts réunis dans cette galerie. Le nom affiché sur chaque exemple fait référence. Les pages modèles et les comparatifs vous aident à choisir le parcours adapté ; vérifiez ensuite le devis actuel avant de générer.",
    promptPatterns: "Décrivez d’abord le sujet, l’action et le mouvement de caméra. Avec une image de départ, précisez ce qui bouge et ce qui reste. Gardez le même brief pour comparer les modèles et ne changez qu’une instruction à la fois.",
    strengthsLimits: "Comparez le mouvement, le cadrage et la continuité du sujet sur tout le clip. Veo et Omni ne partagent pas toutes les sources ni toutes les options de montage : vérifiez le modèle et le mode avant d’ajouter des images, références ou vidéos. Un exemple réussi ne garantit pas le même résultat avec un nouveau prompt.",
    pricingNotes: "La fiche de l’exemple affiche le tarif actuel estimé du rendu. Votre prochaine génération utilise le devis actuel selon le modèle, les sources, la durée et la résolution. Reprenez les réglages disponibles, ajoutez vos propres sources si nécessaire et vérifiez le devis avant l’envoi.",
    faq: [
      {
        question: "Pourquoi des exemples Gemini Omni figurent-ils dans cette galerie Veo ?",
        answer: "Cette galerie regroupe les exemples vidéo de Google, dont Veo et Gemini Omni. Ils restent des modèles distincts : consultez le nom indiqué sur l’exemple et le comparatif Omni versus Veo pour choisir le parcours adapté.",
      },
      {
        question: "Comment recréer un exemple Veo ou Omni ?",
        answer: "Ouvrez sa fiche pour consulter le prompt, les réglages et le tarif actuel estimé, puis utilisez l’action de recréation. Vérifiez le modèle sélectionné, ajoutez les médias sources nécessaires et consultez le nouveau devis dans le studio avant de générer.",
      },
      {
        question: "Comment comparer Veo 3.1, Fast, Lite et Omni ?",
        answer: "Gardez le même sujet et la même intention, puis comparez le résultat complet et le devis actuel. Précisez le mode d’entrée : les commandes de référence et de montage varient selon le modèle, donc les réglages ne se transfèrent pas tous à l’identique.",
      },
    ],
  },
  luma: {
    heroTitle: 'Exemples vidéo Luma Ray 3.2',
    metaTitle: 'Exemples Luma Ray 3.2 Modify et Reframe | MaxVideoAI',
    metaDescription: "Découvrez les exemples vidéo Luma Ray 3.2 Modify et Reframe, leurs prompts et réglages. Modifiez votre vidéo et consultez le prix avant de générer.",
    subtitle: "Modifiez une scène avec Modify ou adaptez son cadrage avec Reframe : les exemples vidéo Luma Ray 3.2.",
    intro: "Explorez les exemples Luma Ray 3.2 Modify et Reframe. Ouvrez une vidéo pour voir le prompt et les réglages utilisés. Les exemples Ray 2 et Ray 2 Flash conservent le nom de leur modèle d’origine.",
    promptPatterns: "Pour Modify, précisez ce qui doit rester de la vidéo source, puis le changement souhaité. Pour Reframe, indiquez le sujet à garder visible et ce qui doit remplir le nouveau cadre. Les images guides et images clés dépendent du mode choisi.",
    strengthsLimits: "Évaluez la fidélité à la vidéo source, le respect de la modification demandée et la continuité du sujet. Ray 3.2 ne génère pas d’audio dans MaxVideoAI. Les sources et réglages acceptés diffèrent de Ray 2 et Ray 2 Flash : vérifiez le modèle de chaque exemple. Extend de Ray 3.2 ajoute cinq nouvelles secondes vers l’avant ou l’arrière uniquement depuis une génération Luma directe admissible de votre compte. Imports et copies publiques ne fournissent pas cette provenance. Images clés de création et images guides Modify restent distinctes et ne s’ajoutent pas à Extend ; aucun assemblage automatique avec l’original n’est promis.",
    pricingNotes: "La fiche indique le tarif actuel estimé de l’exemple. Votre nouvelle vidéo fait l’objet d’un devis selon le mode et les réglages choisis. Consultez ce prix avant de générer et commencez par un essai court avant de réaliser une modification plus longue.",
    faq: [
      {
        question: "Comment reprendre une modification vidéo Luma ?",
        answer: "Ouvrez l’exemple pour consulter son prompt et ses réglages, puis adaptez les consignes à votre propre vidéo. Les fichiers sources privés ne sont pas inclus et une nouvelle génération peut donner un résultat différent.",
      },
      {
        question: "Ray 3.2 génère-t-il de l’audio ?",
        answer: "Non. Les exemples Ray 3.2 sont des vidéos sans son. Ajoutez séparément une voix, de la musique ou des effets sonores.",
      },
      {
        question: "Faut-il utiliser Modify ou Reframe ?",
        answer: "Modify sert à modifier le contenu visuel d’une vidéo source. Reframe permet d’en adapter le cadrage. Consultez la fiche du modèle pour les sources et réglages acceptés dans chaque mode.",
      },
    ],
  },
  wan: {
    ...getEvergreenExampleFamilyCopy('fr', 'Wan'),
    sectionTitles: ['Écrire un prompt vidéo Wan', 'Évaluer les résultats Wan 3 et Prime', 'Tarif actuel estimé et devis Wan actuel'],
    promptPatterns: "Décrivez un sujet, une action principale et un mouvement de caméra. Si le plan comporte plusieurs étapes, précisez leur ordre et gardez une séquence facile à suivre. Ne changez qu’une consigne à la fois pendant vos essais.",
    strengthsLimits: "Regardez tout le clip pour repérer les changements de sujet, les coupes inattendues et les mouvements qui s’écartent du prompt. Les sources, durées et formats proposés varient selon le modèle Wan et le mode choisi.",
    pricingNotes: "La fiche de l’exemple affiche son tarif actuel estimé. Le modèle, la durée et les autres réglages déterminent un nouveau devis dans le studio. Consultez-le avant de générer et commencez par un essai court pour évaluer le résultat.",
    faq: [
      {
        question: "Puis-je partir d’un exemple Wan pour créer ma vidéo ?",
        answer: "Oui. Consultez son prompt et ses réglages, puis adaptez-les dans le studio. Ajoutez vos propres médias si le mode choisi en demande. Reprendre le même prompt ne garantit pas un résultat identique.",
      },
      {
        question: "Peut-on adapter un exemple Wan au format vertical ?",
        answer: "Vérifiez que le modèle et le mode choisis acceptent le format souhaité. Adaptez le cadrage pour garder le sujet et l’action visibles, puis contrôlez le résultat sur un essai.",
      },
      {
        question: "Changer la durée modifie-t-il le prix avec Wan ?",
        answer: "La durée fait partie des réglages qui peuvent modifier le devis. Choisissez le modèle et les options dont vous avez besoin, puis consultez le prix affiché avant de générer.",
      },
    ],
  },
  magi: {
    "heroTitle": "Exemples vidéo MAGI-2 et prompts",
    "metaTitle": "Exemples vidéo MAGI-2 et prompts",
    "metaDescription": "Regardez les vidéos MAGI-2 avec leur prompt et leurs réglages. Comparez une poursuite avant et après retouche et découvrez les images de référence.",
    "heroLink": {
      "label": "Voir la fiche MAGI-2",
      "href": "/fr/modeles/magi-2"
    },
    "subtitle": "Un adieu sur la plage, une course contre la montre dans le désert et une mante religieuse au volant. Ouvrez un film pour lire le prompt et retrouver les réglages du plan.",
    "intro": "Dans Santa Cruz, écoutez le silence entre les deux répliques. Dans La serre, suivez la porte jaune jusqu’à son arrêt. Les deux prompts donnent une durée précise au dernier geste.",
    "promptPatterns": "Pour reprendre La serre, fixez la caméra et décrivez un seul mouvement. La jardinière fait coulisser la porte vers la gauche, la lâche et reste à droite du cadre. Réservez la dernière seconde au cadrage final.",
    "strengthsLimits": "The Last Second utilise une image pour la montre et une autre pour la conductrice. Suivez le cadran et le costume à chaque coupe. Pour fixer la composition de fin, fournissez les images de départ et de fin.",
    "pricingNotes": "Lorsqu’elle est disponible, l’estimation porte sur un nouveau rendu de même durée. MAGI-2 produit de 4 à 30 secondes en 1080p. Le son est facultatif et son activation ne change pas le tarif. Vérifiez le devis dans l’app avant de lancer le rendu.",
    "coverAlt": "Un funiculaire en papier approche d’une gare à flanc de falaise dans un décor miniature",
    "faq": [
      {
        "question": "Quel exemple reprend un prompt seul ?",
        "answer": "Santa Cruz décrit en 21 secondes l’arrivée de Riley, le cadeau de Ray et leur dernière étreinte. Le prompt précise les raccords du sac, du téléphone et de l’étui."
      },
      {
        "question": "Comment comparer les deux versions de La boutonnière ?",
        "answer": "Regardez d’abord la version originale avec le conducteur humain. Dans la version Vesper, une mante religieuse prend sa place. Le plan du marché aux fleurs a été corrigé en postproduction."
      },
      {
        "question": "Puis-je réutiliser les réglages d’un film ?",
        "answer": "Ouvrez le film, consultez ses sources et reprenez le prompt dans l’app. Vérifiez les médias joints et la durée avant de demander le devis. Le résultat varie à chaque génération."
      }
    ],
    "sectionTitles": [
      "Régler le rythme d’un plan",
      "Choisir les bonnes références",
      "Estimer le prix du rendu"
    ]
  },
  happywan: {
    metaTitle: 'Exemples vidéo et prompts HappyWan et HappyWan Prime',
    metaDescription: 'Découvrez les exemples de HappyWan et HappyWan Prime. Ouvrez un clip pour connaître son modèle, son prompt, ses réglages et son tarif actuel estimé.',
    heroTitle: 'Exemples vidéo et prompts HappyWan et HappyWan Prime',
    subtitle: 'Une galerie commune aux deux variantes HappyWan d’Alibaba. Retrouvez le prompt et les réglages sur la fiche de chaque vidéo.',
    intro: 'Chaque exemple publié indique la variante utilisée. Regardez le clip en entier et observez comment le prompt décrit l’ouverture, l’action et la fin. Les fiches modèles détaillent les réglages disponibles pour votre propre scène.',
    sectionTitles: ['Préparer un brief pour une scène longue', 'Choisir entre Créer, Modifier et Prolonger', 'Comparer les tarifs actuels'],
    promptPatterns: 'Prévoyez une ouverture, une action principale et un dernier temps pour un clip long. Si vous ajoutez des références, donnez un rôle précis à chaque image, vidéo ou fichier audio dans le prompt.',
    strengthsLimits: 'Créer produit un nouveau clip à partir de texte, d’images ou de références. Modifier retouche une vidéo source. Prolonger génère la suite dans un segment séparé. HappyWan et Prime partagent ces modes et produisent des clips de 2 à 45 secondes dans Créer.',
    pricingNotes: 'La fiche vidéo indique le prompt, les réglages utilisés et le tarif actuel estimé. Pour reprendre l’exemple, sélectionnez la variante, ajoutez vos propres sources si nécessaire et vérifiez le nouveau devis dans le studio.',
    faq: [
      { question: 'La galerie couvre-t-elle les deux variantes HappyWan ?', answer: 'HappyWan et HappyWan Prime partagent cette galerie. Chaque clip publié affiche son modèle et ses réglages.' },
      { question: 'Puis-je adapter un exemple HappyWan ?', answer: 'Ouvrez la fiche vidéo pour lire le prompt et les réglages, puis reprenez-les dans le studio. Ajoutez vos propres références ou votre clip source si le mode l’exige.' },
      { question: 'Comment comparer les tarifs de HappyWan et de Prime ?', answer: 'Sélectionnez tour à tour les deux variantes avec le même mode, la même résolution, la même durée et les mêmes sources. Comparez les devis dans le studio avant de générer.' },
    ],
  },
  'happy-horse': {
    heroTitle: 'Exemples vidéo Happy Horse 1.1 et 1.0',
    subtitle: 'Regardez des vidéos Happy Horse 1.1 et 1.0, puis ouvrez-les pour voir leurs prompts, réglages et tarifs actuels estimés.',
    intro: 'Comparez les exemples Happy Horse 1.1 et 1.0 en regardant chaque clip jusqu’au bout. Le nom du modèle d’origine reste affiché sur chaque vidéo. Ouvrez-la pour examiner le prompt, la durée et les réglages, puis consultez le devis actuel avant de créer la vôtre.',
    promptPatterns: 'Décrivez le sujet, une action visible et la direction de caméra. Si vous partez d’une image, précisez ce qui doit bouger tout en préservant le cadrage de départ.',
    strengthsLimits: 'Vérifiez la stabilité du sujet, le mouvement et le cadrage jusqu’à la fin. Un exemple ne garantit pas le même résultat ni les mêmes commandes avec les versions 1.1 et 1.0.',
    pricingNotes: 'La fiche indique le tarif actuel estimé de l’exemple. Le studio calcule un nouveau devis selon le modèle, la durée et les réglages choisis.',
    faq: [
      { question: 'Toutes ces vidéos utilisent-elles Happy Horse 1.1 ?', answer: 'Non. La galerie contient aussi des résultats Happy Horse 1.0. Vérifiez le modèle indiqué sur chaque vidéo.' },
      { question: 'Puis-je partir d’un exemple Happy Horse ?', answer: 'Ouvrez sa fiche pour consulter le prompt et les réglages, puis adaptez-les dans le studio. Ajoutez vos propres médias si nécessaire et vérifiez le nouveau devis.' },
      { question: 'Le même prompt donnera-t-il la même vidéo ?', answer: 'Non. L’exemple sert de point de départ. Examinez le nouveau clip en entier, notamment le mouvement et sa fin.' },
    ],
  },
  kling: {
    ...getEvergreenExampleFamilyCopy('fr', 'Kling'),
    summary: "Kling 3.0 Omni Pro et Standard acceptent les images de référence, les storyboards et la modification d’une vidéo source. Kling 3 Pro et Standard animent une image de départ. Kling 3.0 Omni 4K propose des rendus 4K natifs guidés par références.",
    promptPatterns: "Décidez si l’image importée doit guider la vidéo comme référence ou en être la première image. Utilisez @Image1 et @Video1 pour identifier les sources dans les modes Omni compatibles. En image-vers-vidéo avec Kling 3, décrivez le mouvement à partir de l’image de départ.",
    strengthsLimits: "Kling 3.0 Omni utilise les références pour guider l’identité, le style, le storyboard ou les modifications vidéo. Une référence ne devient pas forcément la première image. Kling 3 en image-vers-vidéo anime l’image importée. Vérifiez le modèle et le mode avant de reprendre des sources. Kling Omni Standard, Pro et 4K distinguent Reference, qui guide un nouveau clip avec durée demandée, d’Edit, qui reprend durée et cadrage de la source. Ils n’offrent pas Extend. Ces opérations Omni ne se transfèrent pas à Kling 3 ni aux anciens Kling ; Kling 2.5 Turbo et 2.6 Pro acceptent une image de fin facultative en image-vers-vidéo.",
    pricingNotes: "Comparez des durées, formats, options audio et résolutions équivalents dans les modes disponibles. La fiche affiche une estimation actuelle pour les réglages indiqués ; le studio affiche le devis actuel pour le modèle et les réglages choisis. Vérifiez-le avant de générer.",
    faq: [
      {
        question: 'Quelle durée peuvent atteindre les vidéos Kling AI ?',
        answer:
          'Kling 3.0 Omni Standard et Pro prennent en charge des rendus guidés par références jusqu’à 15 secondes en 1080p, avec V2V depuis vidéo source sur Standard et Pro. La route O3 4K sert aux rendus 4K natifs guidés par références, tandis que Kling 3 reste la route image-vers-vidéo avec image de départ.',
      },
      {
        question: 'Combien de temps Kling AI met-il pour générer une vidéo ?',
        answer: "Le temps de génération dépend du modèle, de la durée, des sources, de l’audio, de la résolution et de la demande du moment. Il n’existe pas de délai fixe pour tous les clips. Un essai court permet d’évaluer le résultat et l’attente avec vos réglages.",
      },
      {
        question: 'Quel modèle Kling AI utiliser pour les prompts et les exemples ?',
        answer: "Utilisez Kling 3.0 Omni Standard ou Pro pour guider la vidéo avec des références, un storyboard ou @Video1. Choisissez Kling 3 Standard ou Pro lorsque l’image importée doit être la première image visible.",
      },
      {
        question: 'Comment utiliser Kling AI pour des tests de prompt en image-vers-vidéo ?',
        answer:
          'Pour O3, donnez un rôle clair à chaque référence avec @Image1, @Image2 ou @Video1. Pour Kling 3, partez d’une image source claire, d’une instruction de mouvement et d’un objectif caméra, car l’image doit ouvrir le clip.',
      },
      {
        question: 'Comment adapter des prompts Kling AI entre Kling 3 Pro et Kling 3 Standard ?',
        answer: "Gardez le même sujet, la même action, la même direction de caméra et des réglages équivalents pour comparer Kling 3 Pro et Standard. Examinez les vidéos complètes et les devis actuels. Les deux animent l’image de départ ; Omni est un choix distinct pour les références.",
      },
    ],
  },
  seedance: {
    ...getEvergreenExampleFamilyCopy('fr', 'Seedance'),
    summary: "Seedance 2.5 permet de créer des vidéos de 4 à 30 secondes jusqu’en 4K, avec audio généré, références, édition et prolongation. Seedance 2.0 reste disponible en 4K. Utilisez Fast pour tester plusieurs variantes et Mini pour limiter le coût d’une série. Les vidéos 1.5 Pro restent visibles. Vous ne pouvez plus en créer avec cette version.",
    promptPatterns:
      'Pour Seedance 2.5, décrivez l’action principale, le mouvement de caméra et le rôle de chaque référence avant de détailler le décor. Gardez la même structure de prompt quand vous comparez 2.5 avec Seedance 2.0, Fast ou Mini.',
    strengthsLimits:
      'Seedance 2.5 accepte les références mixtes, la retouche et la prolongation. Selon le mode, choisissez le 480p, le 720p, le 1080p ou la 4K. Le mode Draft permet de vérifier le rythme avant le rendu final.',
    pricingNotes: "La durée, le son et les fichiers fournis peuvent modifier le prix. Consultez le tarif actuel estimé sur la fiche lorsqu’il est disponible. Vérifiez ensuite le devis pour vos propres réglages dans le studio.",
    faq: seedanceFaq(),
  },
  ltx: {
    ...getEvergreenExampleFamilyCopy('fr', 'LTX'),
    sectionTitles: ['Prompts LTX 2.3 et 2.5', 'Comparer Pro et Fast', 'Combien coûterait votre version ?'],
    summary: "LTX 2.5 Pro et Fast peuvent créer une scène à partir d’une voix enregistrée. En mode audio vers vidéo, utilisez un extrait de 2 à 10 secondes avec Pro ou de 2 à 20 secondes avec Fast. L’enregistrement donne le rythme à la scène. Ce mode ne clone pas la voix. Les exemples LTX 2.3 et LTX 2 conservent leurs réglages d’origine.",
    promptPatterns: "Précisez le sujet, l’action, le mouvement de caméra et le style visuel. Essayez « Une potière soulève un bol bleu dans la lumière du matin. La caméra avance lentement. » Pour comparer, gardez la même action et passez au plan fixe.",
    strengthsLimits: "Partez de la même image et regardez les deux vidéos jusqu’au bout. Le sujet reste-t-il reconnaissable quand la caméra bouge ? Pour recadrer sans prompt, Reframe de LTX 2.3 standard conserve la durée d’origine, jusqu’à 60 secondes en 720p ou 1080p. Cette fonction est absente de LTX 2.3 Fast, LTX 2.5 Fast et LTX 2.5 Pro.",
    pricingNotes: "Le prix affiché, s’il est disponible, est une estimation au tarif actuel pour une nouvelle vidéo. À partir d’un texte ou d’une image, le prix de LTX 2.5 dépend de la durée et de la résolution du résultat. En mode audio vers vidéo, c’est la durée de l’enregistrement qui compte. Vérifiez le devis avant de lancer la création.",
    faq: [
      {
        question: "Où trouver des exemples de prompts LTX 2.3 ?",
        answer: "Repérez les vidéos LTX 2.3 Pro ou LTX 2.3 Fast dans la galerie. Ouvrez un exemple pour lire le prompt d’origine et les réglages, puis consultez la fiche du modèle pour connaître les modes disponibles. Utilisez « Suivant » pour voir les anciens exemples, dont ceux de LTX 2. La version affichée permet de les distinguer de LTX 2.5.",
      },
      {
        question: "Comment structurer un prompt LTX 2.3 ?",
        answer: "Indiquez le sujet et une seule action, puis précisez le mouvement de caméra et le style visuel. Pour animer une image, décrivez ce qui change après la première image. Pour comparer les prompts, gardez la même version de LTX 2.3, la même durée et le même cadrage.",
      },
      {
        question: "Quels sont les meilleurs exemples de prompts LTX 2.5 pour commencer ?",
        answer: "Choisissez une vidéo LTX 2.5 avec une seule action facile à suivre. Lisez le prompt et revoyez le plan. Quels mots décrivent le mouvement du sujet ? Lesquels guident la caméra ?",
      },
      {
        question: "Comment faut-il structurer un prompt LTX 2.5 ?",
        answer: "Décrivez le plan dans l’ordre où il se déroule. Essayez « Gros plan sur un bol bleu posé sur un tour de potier, dans une lumière douce. Le tour ralentit et s’arrête. La caméra reste fixe. » Modifiez une seule consigne à la fois pour en observer l’effet.",
      },
      {
        question: "Quels réglages comptent le plus pour les résultats LTX 2.5 ?",
        answer: "À partir d’un texte ou d’une image, comparez la durée, le format, la résolution et la fréquence d’images. Pour tester un mouvement de caméra, gardez le même modèle et la même image de départ. Avec une piste audio, vérifiez d’abord sa durée.",
      },
      {
        question: "Comment faut-il prompter LTX 2.5 en image-vers-vidéo ?",
        answer: "L’image de départ montre déjà le sujet et le décor. Précisez ce qui bouge, ce qui reste fixe et le cadrage final. Pour une photo de bol, essayez « Le bol tourne lentement. La caméra avance jusqu’à ce que l’émail remplisse le cadre. »",
      },
      {
        question: "Quel modèle LTX utiliser : LTX 2.5 Pro ou LTX 2.5 Fast ?",
        answer: "Pour un enregistrement de 12 secondes, choisissez Fast. Pro accepte jusqu’à 10 secondes d’audio. Si l’extrait convient aux deux modèles, utilisez le même prompt et les mêmes fichiers, regardez les deux plans en entier et comparez les devis.",
      },
      {
        question: "Peut-on utiliser une voix de référence avec le mode audio vers vidéo de LTX 2.5 ?",
        answer: "Utilisez une voix enregistrée comme piste audio. Prévoyez de 2 à 10 secondes avec Pro ou de 2 à 20 secondes avec Fast. Sans image de départ, le prompt est obligatoire. Essayez « Elle lève les yeux quand la voix off marque une pause. » Ce mode ne permet pas de cloner la voix pour lui faire lire un autre texte.",
      },
    ],
  },
  pika: {
    heroTitle: 'Exemples vidéo Pika 2.2',
    subtitle: 'Regardez des résultats Pika 2.2, puis consultez le prompt, les réglages et le tarif actuel estimé de chaque vidéo.',
    intro:
      'Explorez les résultats Pika 2.2 en regardant chaque clip jusqu’au bout. Ouvrez une vidéo pour voir son prompt et ses réglages, puis adaptez son idée dans le studio. Un exemple sert de point de départ : vérifiez le nouveau rendu et son devis avant de l’utiliser.',
    promptPatterns:
      'Décrivez le sujet, une action claire, le style visuel et une consigne de caméra concise. Ne changez qu’une instruction à la fois lors de vos essais.',
    strengthsLimits:
      'Regardez le clip entier pour vérifier la cohérence du sujet, la lisibilité du mouvement et la fin. Une vignette ne montre pas la qualité d’une transition.',
    pricingNotes:
      'La fiche indique le tarif actuel estimé. La durée et les réglages de sortie influencent le nouveau devis dans le studio ; consultez-le avant de générer des variantes.',
    faq: [
      {
        question: 'Comment réutiliser efficacement un exemple Pika ?',
        answer: 'Ouvrez la fiche pour consulter le prompt et les réglages. Adaptez le sujet ou le style, puis vérifiez le nouveau résultat sans supposer un mouvement identique.',
      },
      {
        question: 'Ces exemples Pika conviennent-ils aux variantes pour réseaux sociaux ?',
        answer: 'Ils peuvent inspirer des variantes courtes. Vérifiez le clip entier, le format et les conditions d’utilisation avant publication.',
      },
      {
        question: 'Comment garder des coûts Pika stables ?',
        answer: 'Choisissez la durée et les réglages de sortie souhaités, puis vérifiez le devis actuel avant chaque série.',
      },
    ],
  },
  hailuo: {
    ...getEvergreenExampleFamilyCopy('fr', 'MiniMax (Hailuo)'),
    summary: "Chaque exemple MiniMax ou Hailuo garde le nom du modèle qui l’a généré. Comparez le mouvement, la continuité et l’éventuel audio sur tout le clip. Les fiches H3 et H3 Max détaillent les sources et réglages disponibles pour votre projet.",
    promptPatterns: "Commencez par le sujet, une action claire et la direction de caméra. Ajoutez les indications de scène ou de son pertinentes pour le modèle choisi. Pour les références, donnez un rôle précis à chaque source autorisée et vérifiez que le modèle accepte ce type d’entrée.",
    strengthsLimits: "Évaluez le résultat complet : identité du sujet, mouvement, cadrage et éventuel audio généré. H3 Max, H3 et les anciens Hailuo ont des modes et des choix de sortie différents. Un exemple montre un résultat, sans établir une cohérence parfaite ni des commandes identiques pour toute la famille. Recast et Relight de H3 Max sont des opérations spécialisées sur source, distinctes de la création avec références mixtes. Recast accepte une source de 5–30 secondes, avec des plans de 15 secondes maximum ; Relight exige une préparation à 24 i/s et propose seul le 2K. Les nouveaux H3 Max Extend, Insert et Reframe restent en attente. Ces opérations ne se transfèrent pas à H3 ni aux anciens Hailuo.",
    pricingNotes: "Comparez H3 et H3 Max avec le même brief et le même objectif de sortie. La fiche affiche une estimation actuelle pour les réglages indiqués ; le studio fournit le devis actuel pour votre prochain rendu. Validez un plan court, puis développez les versions qui répondent à vos critères visuels.",
    faq: [
      {
        question: "Pourquoi MiniMax H3 et H3 Max figurent-ils dans la galerie Hailuo ?",
        answer: "Cette galerie réunit les modèles vidéo MiniMax, dont H3, H3 Max et les versions Hailuo précédentes. Chaque vidéo indique le modèle utilisé. Les anciens exemples ne décrivent pas les capacités de H3 ou H3 Max.",
      },
      {
        question: "Comment choisir entre MiniMax H3 et H3 Max ?",
        answer: "Ouvrez le comparatif H3 versus H3 Max et leurs pages modèles. Comparez les sources acceptées, les résolutions proposées et le devis actuel avec votre résultat visé, puis examinez les exemples du modèle exact que vous comptez utiliser.",
      },
      {
        question: "Puis-je reprendre un exemple MiniMax dans mon studio ?",
        answer: "Ouvrez sa fiche, examinez le prompt et les réglages enregistrés, puis utilisez l’action de recréation. Ajoutez vos propres médias nécessaires et vérifiez le devis actuel avant de générer ; un exemple public ne donne pas accès aux fichiers sources privés.",
      },
    ],
  },
  grok: {
    heroTitle: 'Exemples et prompts Grok Imagine Video 1.5',
    subtitle: 'Exemples Grok Imagine Video 1.5 en texte-vers-vidéo, animation depuis une image d’ouverture et références.',
    intro:
      'Explorez Grok Imagine Video 1.5, développé par xAI, avec des exemples à partir de texte, d’une image d’ouverture ou d’une à sept images de référence. La galerie sert à choisir une stratégie d’entrée, pas à supposer qu’un prompt unique fonctionnera dans tous les modes. Le texte convient quand la composition peut être inventée depuis le brief. Une image d’ouverture est préférable quand le premier cadrage, la place du sujet, le produit, la tenue ou la palette existent déjà. Plusieurs références sont utiles lorsque chaque source autorisée joue un rôle distinct : identité, objet, décor ou lumière. Pour lire un exemple, observez ensemble le prompt, le mode, la durée, la résolution, le cadrage et la sortie acceptée. Une belle vignette ne prouve ni la fidélité aux références, ni la stabilité des mains, ni la lisibilité d’un texte fortuit, ni la continuité jusqu’au dernier temps. Définissez donc les critères d’acceptation avant le rendu et conservez une validation humaine pour les ressemblances, les droits sur les sources et la sécurité de marque.',
    promptPatterns:
      'En texte-vers-vidéo, précisez le sujet, l’action, la caméra et la lumière, puis décrivez la fin qui doit rester visible à l’arrêt du clip. Gardez une action principale et une intention de caméra afin de pouvoir diagnostiquer un échec de mouvement. Avec une image d’ouverture, décrivez seulement ce qui doit évoluer : ce qui reste fixe, ce qui bouge, la réaction de la caméra et les détails visuels à préserver. Évitez de demander simultanément une refonte de la source et sa conservation exacte. Pour les références, attribuez un rôle clair à chaque image au lieu de répéter toutes ses caractéristiques dans le prompt. Nommez les images dans l’ordre et indiquez laquelle contrôle la personne, le vêtement, l’objet, le lieu ou la palette, puis expliquez comment ces rôles se rencontrent dans un seul plan. Une ou deux références précises sont souvent plus faciles à interpréter que sept sources contradictoires. Placez les contraintes négatives après la direction positive du plan et réservez-les aux risques visibles : logo indésirable, sujet dupliqué, membre supplémentaire, sous-titre accidentel ou coupe de caméra. Pour comparer deux prompts, ne changez qu’une variable et gardez les sources, la durée, la résolution et le cadrage identiques.',
    strengthsLimits:
      'Partez d’un texte, d’une première image ou de plusieurs images de référence. Les modes texte et image peuvent utiliser le niveau de sortie supérieur affiché par leur page modèle, alors que le mode référence reste limité aux choix 480p ou 720p indiqués. En image-vers-vidéo, l’image d’ouverture détermine le cadrage ; il ne faut donc pas en déduire un réglage de ratio séparé. Le mode référence reçoit des images, pas une vidéo source, une piste audio ou un document générique. Ajouter des références complexifie la direction et ne garantit pas la cohérence. Évaluez séparément la lisibilité de l’ouverture, l’identité du sujet, le mouvement, l’anatomie, la géométrie, les textes ou filigranes indésirables et le dernier temps. Cette page ne revendique ni audio natif, ni exécution directe chez xAI, ni lip sync garanti, ni typographie parfaite, ni commande absente du mode choisi. Les files d’attente, la disponibilité et le devis exact peuvent évoluer sans modifier le contrat créatif ; consultez donc les détails live du modèle et le prix préalable au rendu. Pour une ressemblance ou un produit sensible, lancez d’abord un diagnostic court, inspectez toutes les images du clip et imposez une approbation humaine avant publication.',
    pricingNotes:
      'Vérifiez le devis avec vos réglages avant de lancer la génération. Commencez par un diagnostic court en 480p ou 720p pour les références, ou par un test texte/image en 720p, avant d’augmenter les réglages disponibles du mode retenu. Le devis référence doit tenir compte du nombre réel d’images au lieu d’employer une hypothèse générique de texte-vers-vidéo. Comparez les coûts uniquement lorsque mode, durée, résolution et nombre de références correspondent. Conservez aussi les essais rejetés dans le suivi de production afin de ne pas juger vitesse et stabilité à partir des seuls résultats réussis.',
    faq: [
      { question: 'Grok peut-il partir d’une image ?', answer: 'Oui. L’image-vers-vidéo utilise une image d’ouverture et le prompt dirige le mouvement depuis cette composition. Le mode référence accepte plusieurs images avec des rôles nommés. Choisissez l’image d’ouverture pour un cadre autoritaire unique, et les références quand identité, objet, décor ou palette proviennent de sources autorisées distinctes.' },
      { question: 'Combien de références puis-je utiliser ?', answer: 'Le workflow référence accepte une à sept images. Cette capacité n’est pas un objectif : utilisez seulement les sources nécessaires, donnez à chacune une fonction distincte et retirez les éléments redondants ou contradictoires. Gardez aussi leur ordre stable entre deux tests afin d’attribuer les changements au prompt plutôt qu’à une liste réorganisée.' },
      { question: 'Où vérifier les réglages disponibles ?', answer: 'La fiche Grok Imagine Video 1.5 présente les réglages de chaque mode. Create affiche le devis selon le mode, la durée, la résolution et les références choisies.' },
      { question: 'Comment évaluer un exemple Grok ?', answer: 'Vérifiez que la composition initiale ou les références nommées restent reconnaissables, puis notez mouvement, caméra, anatomie, géométrie, texte parasite, filigrane et dernier temps. Regardez le clip entier plutôt qu’une vignette et traitez tout comportement demandé mais absent comme une donnée du test, sans le justifier après coup.' },
    ],
  },
  flux: {
    "metaTitle": "Exemples FLUX 3, FLUX 3 Draft et FLUX 3 Max | MaxVideoAI",
    "heroTitle": "Exemples FLUX 3, FLUX 3 Draft et FLUX 3 Max",
    "subtitle": "Explorez les vidéos FLUX 3, FLUX 3 Draft et FLUX 3 Max avec leurs prompts et réglages d’origine. Le modèle utilisé est indiqué sur chaque clip.",
    "heroLink": { "label": "Découvrir FLUX 3 Max", "href": "/fr/modeles/flux-3-max" },
    "intro": "Explorez les vidéos FLUX 3 et FLUX 3 Draft avec leurs prompts d’origine, leurs réglages et leurs sources. Les deux modèles proposent le texte-vers-vidéo, l’animation d’une image initiale, les transitions entre première et dernière images et un parcours Extend distinct pour prolonger un clip. Draft permet l’exploration en 720p ; FLUX 3 standard possède sa propre option de résolution supérieure. FLUX 3 Max est une variante post-entraînée de FLUX 3 Video de Black Forest Labs, avec audio généré facultatif, clips de 5 à 20 secondes, images clés positionnées et sortie 720p ou 1080p par mise à l’échelle. Chaque vidéo conserve le modèle exact qui l’a générée. Comparez les contrôles et le devis actuel du modèle choisi avant de créer un nouveau clip.",
    "promptPatterns": "Décrivez une scène claire : un sujet, une action physique, un mouvement de caméra et une fin. En image-vers-vidéo, indiquez ce qui bouge tout en conservant la composition initiale. Pour une transition entre une première et une dernière image, choisissez des sources compatibles et expliquez le mouvement qui les relie. Avec l’audio de Max, identifiez la personne qui parle, placez ses paroles entre guillemets et décrivez l’ambiance sonore. Adaptez la longueur du dialogue à la durée. Revoyez le résultat complet, y compris le mouvement, les mains, les reflets et le son.",
    "strengthsLimits": "Comparez Max, standard et Draft avec un brief identique, puis jugez chaque résultat séparément. Un clip Draft ou standard ne démontre pas la qualité de Max. Les images guident le plan sans garantir une identité ou une géométrie parfaite. Max propose l’audio en option et le 1080p par mise à l’échelle. Standard et Draft ont leurs propres commandes, dont le parcours Extend séparé. Consultez la page du modèle choisi pour connaître les limites des sources et les réglages pris en charge. FLUX 3 standard et Draft acceptent aussi 1–10 images clés indexées. FAST Edit appartient uniquement à FLUX 3 standard en 720p et reprend durée, cadrage et audio de la source. Enhance exige votre propre Draft natif admissible et un cache apparié qualifié ; un MP4 public ou un résultat Draft Extend ne le fournit pas. Enhance possède son devis distinct et ne se transfère pas à Max.",
    "pricingNotes": "Le devis dépend du modèle, de la durée, de la résolution et du mode. Vérifiez le prix avant la génération et gardez des réglages identiques pour comparer deux modèles. Le montant affiché dans MaxVideoAI est le prix client ; une promotion du fournisseur ne promet pas une remise identique au client.",
    "faq": [
      {
        "question": "Quelles vidéos ont été générées avec FLUX 3 Max ?",
        "answer": "Lisez le modèle indiqué sur chaque vidéo. La galerie comprend aussi des vidéos FLUX 3 standard et Draft, qui conservent leurs libellés d’origine."
      },
      {
        "question": "FLUX 3 Max peut-il générer du son ?",
        "answer": "Oui. Activez l’audio généré et décrivez le dialogue, la musique ou l’ambiance dans le prompt. Désactivez cette option pour un clip muet."
      },
      {
        "question": "Peut-on fournir une première et une dernière image ?",
        "answer": "Oui. Choisissez le parcours première/dernière image et fournissez les deux sources. Gardez un sujet et une perspective compatibles, puis décrivez une transition plausible."
      },
      {
        "question": "Peut-on guider FLUX 3 Max avec des images clés positionnées ?",
        "answer": "Oui. Placez 1 à 10 images à des positions choisies sur la timeline à 24 images par seconde. Elles guident des états visuels à des moments précis ; ce ne sont ni des références libres de personnages ni des coupes garanties. Décrivez le mouvement entre des images compatibles et examinez les transitions obtenues."
      },
      {
        "question": "Quel modèle FLUX peut prolonger une vidéo ?",
        "answer": "Utilisez le parcours Extend distinct de FLUX 3 standard ou de FLUX 3 Draft. L’intégration Max possède ses propres modes de génération."
      }
    ]
  },
};
