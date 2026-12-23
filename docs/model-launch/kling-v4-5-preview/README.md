# Kling 4.5 Preview sur MaxVideoAI

## Périmètre du lancement

Le modèle `kling-v4-5-preview` utilise les routes fal de
[texte vers vidéo](https://fal.ai/models/kling/v4.5-preview/text-to-video/api),
[d’image vers vidéo](https://fal.ai/models/kling/v4.5-preview/image-to-video/api)
et de [finalisation](https://fal.ai/models/kling/v4.5-preview/draft-to-video/api).
Le modèle accepte un prompt continu, de 3 à 45 secondes et le son natif. En texte,
les changements de plan se décrivent dans le prompt. En image, le cadrage vient
de la première image. Une seconde image peut fixer le dernier cadre. Les sujets
Omni, les références vidéo et le montage de Kling 4.0 restent propres à cette version.

## Prix et finalisation

La [grille de prix](../../engineering/pricing-engine.md) contient 172 sélections
pour les deux modes, 43 durées et deux résolutions. Les prix de référence fal
contrôlés le 22 décembre 2026 sont de 0,066 et 0,246 USD par seconde. La majoration
de 50 % est arrondie au centime supérieur une seule fois sur le total. Dix secondes
coûtent 0,99 USD en Draft 480p, 3,69 USD en 1080p direct et 4,68 USD si le client
achète le Draft puis sa finalisation. Toujours afficher le devis en vigueur.

Dans Créer, une nouvelle prise commence en 480p. L’action sur une prise terminée
demande au serveur le prix, la disponibilité et l’heure limite. Sur les dix retours
directs de la qualification initiale, le délai observé était proche d’une heure.
La valeur en millisecondes de `draft_expires_at` de chaque résultat fait foi.
Aucune durée fixe ne doit être promise. L’expiration concerne la finalisation.
La copie du film dans la bibliothèque reste disponible.

- `frontend/server/kling-v45/source.ts` vérifie le propriétaire, la sortie, le reçu,
  le compte fournisseur et la date. La preuve reste côté serveur dans le journal
  de file. Le contrôle par GET ne commande aucun rendu.
- `frontend/server/kling-v45/workflow.ts` reconstitue la prise entière. La confirmation
  est liée à un montant et une devise. Le serveur compare le prix avant réservation.
- `initial-kling-final.ts` réserve la source dans la transaction du portefeuille.
  Une transaction annulée libère la source. Une soumission incertaine exige une
  vérification du reçu avant toute intervention pour éviter un double débit.
- La route native ne reçoit que l’identifiant du brouillon. Une variation de détail
  reste possible. Conserver l’original, la nouvelle sortie et leur filiation privée.

Les tests hors ligne vérifient l’expiration, les montants, les conflits et le corps
de la requête finale. Le passage 480p vers 1080p doit être qualifié séparément
avec autorisation de dépense avant de présenter un résultat comme finalisé.

## Vérification dans Créer du 23 décembre 2026

Deux prises avec une première image ont suivi le parcours de production de bout en
bout en 480p. Le western de 12 secondes a coûté 1,19 USD et le tableau animé de
16 secondes 1,59 USD. Chaque carte permettait de consulter un devis propre à la
prise, respectivement 4,43 USD et 5,91 USD. Les deux dialogues ont été fermés sans
commande. La durée réellement observée pour confirmer était proche d’une heure.
Une clé de développement différente a bien empêché de récupérer le devis en local.

Les deux MP4 avec son, les vignettes et les aperçus privés refusent les lectures
anonymes. Les images initiales suivent le circuit habituel des images importées.
Les deux images originales ont été créées pour publication. Vérifier le fichier
effectivement accepté par Créer avant toute réutilisation, notamment la conversion
du tableau en WebP. Les vignettes natives suivent le filtre de `thumbnails.ts` et
peuvent avoir plus de pixels que la vidéo. Conserver les deux géométries mesurées.

## Classement et comparatifs

La [revue éditoriale](../../../data/benchmarks/kling-v4-5-preview-evidence.v1.json)
couvre treize prises en 480p, dont une verticale écartée de la sélection publique.
Le 9,2 sur 10 porte sur la réalisation multi-plans et les raccords sonores.
La moyenne technique de fidélité, mouvement et cohérence est de 8,7. Les onze
critères conservent leurs observations et leur niveau de confiance. Les temps
d’inférence des essais restent séparés des mesures de délai en production.

La fiche compare cette version à Kling 4.0 et Seedance 2.6. Le hub ajoute HappyWan
pour les références sur 45 secondes et Wan 3 pour le son enregistré. Les quatre
duels ont une version anglaise, française et espagnole. La sélection de Créer
présente la version 4.5 en texte et en image. Les choix pour modifier un clip
et les recommandations de l’assistant restent distincts.

## Films et référencement

Les originaux Camgraph restent séparés de leurs [copies marketing](../../engineering/marketing-media.md).
Les films externes suivent le [parcours d’import](../../engineering/external-fal-import.md).
Le clip en animation de volume avec les pompiers a été acheté via un intermédiaire.
Il dispose d’une copie marketing et d’une source enregistrée dans la bibliothèque.
Aucun achat MaxVideoAI rétroactif n’est créé.

1. Pour chaque film, vérifier le propriétaire, le modèle, le prompt intégral, le son,
   le format, la durée demandée et les images de début et de fin. Comparer les
   empreintes des fichiers avec le manifeste. Contrôler le film, l’affiche et
   l’aperçu au survol, y compris les requêtes HTTP partielles.
2. Le fichier `frontend/config/kling-v4-5-preview-reviewed-films.json` associe les
   emplacements aux copies vérifiées. Il ne rend aucune vidéo publique. La page
   affiche les films qui correspondent à la sélection publique effective.
3. Après déploiement, créer la collection `examples-kling-v4-5-preview` dans le
   sélecteur Galerie de l’administration. Prévisualiser puis valider l’ordre de
   cette collection, de `family-kling` et de la galerie générale configurée en
   conservant les autres sélections et exclusions. Suivre le [registre](../../engineering/model-registry.md).
4. Faire correspondre chaque entrée de [watch.json](./watch.json) à son adresse
   dans `frontend/config/kling-v4-5-preview-public-watch-identities.json`. Vérifier
   la fiche, le lien vers la galerie, la miniature, la vidéo stable, les images
   sources et l’unicité de l’URL avant approbation éditoriale. Contrôler ensuite
   les pages `/video/`, le balisage VideoObject et les sitemaps publics.
5. Ouvrir les liens depuis les trois langues. Le lecteur reprend la prise exacte.
   La réutilisation copie les images autorisées pour le nouveau compte et recalcule
   son prix. Aucun identifiant de brouillon ou de fournisseur ne doit être transmis.
   Retirer une vidéo de la publication doit faire disparaître son illustration
   des écrans qui dépendent de la sélection.

La motarde illustre le découpage. La boxe illustre le raccord sonore, le tango
les images initiale et finale, et le bus le format large sur 45 secondes.
Les comparaisons portent sur les capacités et les prix. Réserver les comparaisons
visuelles aux essais réellement effectués avec des entrées comparables.
