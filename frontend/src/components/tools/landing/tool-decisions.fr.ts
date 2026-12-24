import type { Decisions } from './tool-decisions';

export const decisionsFr: Decisions = {
  angle: {
    question: 'Peut-on changer l’angle de caméra d’une vidéo existante ?',
    answer: 'Angle crée une nouvelle vue fixe à partir d’une image. Pour préparer un contrechamp, exportez une image de votre vidéo, changez le point de vue dans MaxVideoAI et utilisez le résultat comme première image d’un nouveau plan.',
    cases: [
      ['Dialogue', 'Repérez la direction du regard. Vérifiez la position de l’autre comédien dans le contrechamp.'],
      ['Plan produit', 'Depuis une vue de face, essayez une rotation de 45° pour montrer le relief. Comparez le côté révélé à une photo réelle.'],
      ['Partie cachée', 'L’IA imagine les surfaces invisibles. Vérifiez les oreilles, les poignées, les inscriptions et les reflets.'],
    ],
    related: 'Préparer un champ et un contrechamp dans un storyboard',
  },
  'character-builder': {
    question: 'Comment garder le même personnage d’un plan à l’autre ?',
    answer: 'Enregistrez un portrait net dans Character Studio. Reprenez-le pour les gros plans et créez une planche de référence pour les changements d’angle ou de tenue. Contrôlez les traits à chaque prise.',
    cases: [
      ['Gros plan', 'Préférez un éclairage régulier. Comparez les yeux, la naissance des cheveux et un signe distinctif.'],
      ['Plan large', 'Montrez la silhouette et le costume sous plusieurs angles. Simplifiez les petits accessoires.'],
      ['Changement de rôle', 'Dans Recast, associez le portrait à une vidéo. Vérifiez le premier mouvement de tête et le passage d’une main devant le visage.'],
    ],
    related: 'Comparer les deux méthodes de Recast',
  },
  'background-removal': {
    question: 'Comment obtenir une vidéo sur fond transparent ?',
    answer: 'Choisissez un fond transparent dans l’outil de détourage de MaxVideoAI et exportez en WebM VP9 avec alpha. Testez la vidéo sur un fond vif dans votre logiciel de montage. Les lecteurs qui ignorent le canal alpha peuvent afficher du noir ou le décor d’origine. Choisissez un fond uni si le décor doit rester masqué.',
    cases: [
      ['Incrustation web', 'Testez le WebM sur le fond du site et dans le navigateur prévu. Regardez les cheveux et les gestes rapides.'],
      ['Livraison MP4 ou MOV', 'Choisissez une couleur absente du sujet. Supprimez cette couleur par incrustation au montage.'],
      ['Changement de décor', 'Pour placer un produit dans une nouvelle pièce, décrivez le décor dans l’éditeur vidéo produit. Vérifiez que le produit reste fidèle.'],
    ],
    related: 'Changer le décor d’un plan produit',
  },
  upscale: {
    question: 'Peut-on passer une vidéo de 1080p à 4K ?',
    answer: 'Oui. Dans MaxVideoAI, choisissez 2× pour passer de 1920 × 1080 à 3840 × 2160. La largeur et la hauteur doublent. Chaque image contient alors quatre fois plus de pixels.',
    cases: [
      ['Vidéo verticale', 'Une source de 1080 × 1920 passe à 2160 × 3840 en 2×. La résolution cible s’applique au petit côté.'],
      ['Petite source', 'Un plan de 640 × 360 atteint 2560 × 1440 en 4×. La méthode Détail ne permet pas de viser directement 2160p avec ce fichier.'],
      ['Image bruitée', 'Si le grain scintille ou que les contours bavent, nettoyez un extrait et comparez-le à taille réelle avant d’agrandir la vidéo.'],
    ],
    related: 'Distinguer flou, grain et défauts de compression',
  },
  'video-restoration': {
    question: 'Quelle correction essayer en premier ?',
    answer: 'Faites une pause sur un sujet en mouvement et comparez-le à un élément fixe. Dans MaxVideoAI, choisissez la correction selon la cause du défaut.',
    cases: [
      ['Traînées en mouvement', 'Corrigez le flou de mouvement. Si le fond est net et que le visage reste flou à l’arrêt, examinez la mise au point.'],
      ['Ombres qui fourmillent', 'Réduisez le bruit pour le grain aléatoire. De gros carrés sur les contours évoquent une compression excessive. Essayez la restauration.'],
      ['Images nettes, lecture saccadée', 'Augmentez la cadence avec la fluidification. Contrôlez les croisements et les coupes. La vitesse de lecture reste identique.'],
    ],
    related: 'Vérifier la mise au point d’un plan',
  },
  'motion-transfer': {
    question: 'Comment reproduire un mouvement filmé sur un personnage ?',
    answer: 'Dans Motion Transfer, associez une image du personnage à une vidéo du mouvement complet. « Suivre la gestuelle » guide la pose et le rythme. Pour changer la personne dans la prise existante, commencez par Recast.',
    cases: [
      ['Pas de danse', 'Gardez les pieds visibles et de la place autour des mains. Choisissez un personnage de proportions proches.'],
      ['Geste de 7,5 secondes', '« Suivre la gestuelle » génère 8 secondes puis en garde 7,5. Le prix couvre la durée générée. Vérifiez le dernier temps du mouvement.'],
      ['Réplique', 'Une pose guide peu la bouche. Enregistrez la réplique séparément pour caler les lèvres sur des mots précis.'],
    ],
    related: 'Voir quand utiliser Recast',
  },
  'product-photo-editor': {
    question: 'Comment changer le fond d’une photo produit ?',
    answer: 'Partez d’une photo nette dans MaxVideoAI. Décrivez le décor, la direction de la lumière et les détails à garder. Ajoutez une deuxième image si vous avez un fond précis en tête.',
    cases: [
      ['Exemple de consigne', '« Pose le sac rouge sur le quai mouillé d’une gare. Éclaire-le depuis la gauche. Garde le fermoir argenté, la sangle et les coutures visibles. »'],
      ['Petits caractères', 'Choisissez « Détails fins » et lisez chaque inscription à taille réelle. Gardez le fichier original de l’étiquette pour toute mention exacte.'],
      ['Ombre', 'Vérifiez que l’ombre touche la base du produit, à l’opposé de la lumière. Comptez les anses et les sangles.'],
    ],
    related: 'Changer le décor d’une vidéo produit',
  },
  'product-video-editor': {
    question: 'Comment rééclairer un produit en conservant le mouvement de caméra ?',
    answer: 'Dans l’éditeur vidéo produit, choisissez « Retoucher la prise ». La durée et le cadrage viennent de l’original. Décrivez la lumière et vérifiez le mouvement et le produit sur tout le plan.',
    cases: [
      ['Plan source', 'Choisissez un extrait continu de 2 à 45 secondes à 24–60 i/s. Coupez avant le changement d’angle. Le fichier doit peser au plus 100 Mo.'],
      ['Exemple de consigne', '« Garde le travelling qui suit le sac. Remplace le plafonnier par la lumière froide d’une fenêtre. Conserve le fermoir argenté et le cuir rouge. »'],
      ['Contrôle final', 'Comparez le début et la fin. Avancez image par image sur les reflets, les étiquettes et le passage des mains.'],
    ],
    related: 'Isoler le produit sur fond transparent',
  },
  'lip-sync': {
    question: 'Peut-on synchroniser une photo ou une vidéo avec sa propre voix ?',
    answer: 'Oui. MaxVideoAI Lip Sync accepte un portrait ou une vidéo de visage et une voix enregistrée. Choisissez une seule bouche bien visible. Vérifiez la première consonne, les silences et le dernier mot.',
    cases: [
      ['Portrait', 'Choisissez « Prise courte » pour 2 à 15 secondes ou « Prise longue » pour une réplique allant jusqu’à 45 secondes.'],
      ['Vidéo', 'En prise longue, choisissez deux extraits de même durée. Une voix de 12 secondes demande un plan de 12 secondes à 24–60 i/s.'],
      ['Voix', 'Utilisez un MP3 ou WAV de 15 Mo maximum. Coupez le silence au début et vérifiez que vous avez le droit de reproduire cette voix.'],
    ],
    related: 'Sous-titrer le plan terminé',
  },
  subtitles: {
    question: 'Faut-il exporter en SRT, WebVTT ou MP4 sous-titré ?',
    answer: 'Dans MaxVideoAI, le SRT et le WebVTT donnent une piste de texte modifiable que le lecteur peut masquer. Le MP4 affiche les sous-titres dans l’image et conserve la mise en page choisie.',
    cases: [
      ['SRT', 'Modifiez les mots ou le minutage dans un éditeur compatible. Conservez ce fichier avec la vidéo source.'],
      ['WebVTT', 'Choisissez un fichier .vtt pour un lecteur web compatible. Vérifiez les premières et dernières répliques après import.'],
      ['MP4 sous-titré', 'Utilisez une vidéo pour intégrer le style à l’image. Avec un fichier audio seul, exportez une piste texte.'],
    ],
    related: 'Synchroniser un visage avec une nouvelle voix',
  },
  'video-focus-fix': {
    question: 'L’IA peut-elle corriger une mise au point ratée ?',
    answer: 'MaxVideoAI peut améliorer un visage légèrement flou dans une photo ou une vidéo. L’IA peut aussi inventer des détails. Une lettre illisible dans la source reste invérifiable après correction.',
    cases: [
      ['Flou à l’arrêt', 'Mettez en pause avant le mouvement. Essayez l’intensité normale, puis forte si les yeux restent flous. Surveillez les contours des cils.'],
      ['Flou pendant un virage', 'Si les traînées apparaissent seulement en mouvement, corrigez le flou de mouvement. Comparez un bord mobile à un objet fixe du même plan.'],
      ['Avant livraison', 'Lisez l’extrait à vitesse normale. Vérifiez la texture de peau et la synchronisation du son.'],
    ],
    related: 'Comparer les corrections vidéo',
  },
};
