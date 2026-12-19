# Seedance 2.6 sur MaxVideoAI

## Périmètre

La version standard prend en charge la création à partir de texte, l’animation d’une image, les images de début et de fin, les références, la modification et la prolongation. La 2.6 Flash reste fermée. La 2.5 et sa version Flash conservent leurs pages, leurs tarifs, leurs exemples et leurs historiques.

Consulter les guides du [registre](../../engineering/model-registry.md), des [copies marketing](../../engineering/marketing-media.md), du [lecteur](../../engineering/media-delivery.md), des [notes](scorecards.md) et du [référencement](seo.md).

## Publication par version

Le registre définit les surfaces publiques. L’accès serveur au modèle et la disponibilité du tarif restent indépendants. Sans `--write`, la commande affiche le changement de registre proposé.

```sh
node scripts/prepare-seedance-26-launch.mjs standard
node scripts/prepare-seedance-26-launch.mjs standard --write
```

Le réglage `closed` masque les deux versions. Réserver `both` à une sortie distincte après qualification de la version Flash. Utiliser uniquement le bloc correspondant de [l’exemple d’environnement](../../../frontend/.env.local.example). Pendant un essai restreint, conserver `SEEDANCE_2_6_BYTEPLUS_ADMIN_ONLY=true`. Pour une ouverture publique autorisée, vérifier la liste des modes sur `/api/engines`, les devis non payants et l’absence de la version fermée. Ne jamais copier d’identifiants privés dans le dépôt.

## Prix et admission

La [grille régionale ModelArk](https://console.byteplus.com/ark/region%3Aap-southeast-1/docs/model-pricing) du 18 décembre 2026 fixe les prix par million de jetons. En 720p, la 2.6 standard est à 11,70 USD sans vidéo d’entrée et 7,00 USD avec vidéo. En 1080p, les deux tarifs sont de 12,80 et 7,70 USD. En 4K, ils sont de 5,20 et 3,20 USD. Le devis de la version standard applique le coefficient 2 à la consommation estimée puis arrondit le total au centime supérieur. Les [règles de tarification](../../engineering/pricing-engine.md) séparent ce devis, les jetons réellement consommés et la facture.

Sur le catalogue anonyme, contrôler `modeAvailability` pour les cinq modes. Début et fin utilisent ensemble `i2v`. La modification hérite de la durée de la vidéo source. La liste des modes seule ne garantit pas leur disponibilité. Pour vérifier le devis sans génération, utiliser `/api/pricing/quote`.

## Films retenus

Les onze [identités de lecture](../../../frontend/config/seedance-26-public-watch-identities.json) fixent les chemins canoniques. La collection du modèle est `examples-seedance-2-6`. Les destinations `family-seedance` et `examples` ont leur propre sélection. Conserver les films des autres versions et leurs liens.

| Emplacement | Film | Utilisation |
| --- | --- | --- |
| Ouverture | Tous les étages | 20 s en 720p, quatre références libres. Les deux portraits, la ville et la voiture restent dans cet ordre. |
| Comment écrire un prompt | La Noyée | 30 s en 720p, trois références libres. Les points de coupe observés sont les images 0, 60, 209 et 486 à 24 i/s. |
| Galerie | Photo de mariage, À trois, Encore un étage | Conserver les réglages et le son de chaque rendu original. |
| Six modes | Hors délai, Celles qui restent, Le premier été, L’homme derrière l’objectif, Le peloton invisible, La médaille du soir | Conserver les références et la vidéo source de chaque tâche. La retouche dure 14 s. Le devis reste attaché à la tranche de 15 s. |

Les titres courts du lecteur public sont en anglais dans toutes les langues. La galerie montre un extrait du vrai prompt. Dans Video SEO, seules les fiches **Every Floor**, **The Drowned Heir** et **Hold That Smile** sont retenues pour l’indexation. Conserver les huit autres fiches en brouillon. Elles restent lisibles depuis la galerie avec leurs références et leur prompt. L’activation de la copie marketing et l’approbation SEO sont deux opérations distinctes.

Garder les originaux du compte de création en privé. Les lecteurs, les vignettes, les reprises et les références publiques utilisent exclusivement les copies validées. Les films placés dans la fiche sont déduits des vignettes de sa galerie pour éviter de les afficher deux fois.

Le [plan des démonstrations](storyboards.json) distingue les six démonstrations de chaque version. Pour chaque dérivé, valider d’abord la vidéo d’origine sur la même version. Le retrait de cette vidéo ou une incohérence entre les sources de la copie marketing et celles de la galerie retire aussi la démonstration dérivée. L’ouverture standard retenue est `every-floor`. La variante Flash conserve son intention `taxi`. Les autres films restent disponibles pour la galerie, les réseaux ou le laboratoire de prompts. La première prise d’essai n’est pas automatiquement l’ouverture du site.

Pour la 2.6 standard, utiliser `every-floor` pour l’ouverture et `the-drowned-heir` pour le guide. La sélection fixe l’empreinte des deux originaux et de chaque référence dans l’ordre réel. Vérifier les copies de la vidéo et des images. Pour le guide, les quatre vignettes proviennent du même original et restent distinctes des points de coupe. Les premières idées `relais-refs` et `taxi-refs` gardent leur contrôle séparé à une ou deux références.

Après copie marketing, vérification des droits et mise en galerie autorisée, lancer la prévisualisation ci-dessous avec la session serveur de confiance, `MARKETING_MEDIA_ENABLED=1`, la source de galerie réelle, le compte Camgraph et le même export de sélection. Le premier appel lit la galerie et les fichiers publics, sans écriture en base. Vérifier que le texte du job est celui du film visionné, que les sources et l’affiche correspondent et que la galerie utilise la copie marketing attendue.

```sh
pnpm exec tsx --tsconfig frontend/tsconfig.json scripts/seedance-26-proof.ts "$PRISE" "$JOB_PUBLIC"
# Après revue de ce candidat précis
pnpm exec tsx --tsconfig frontend/tsconfig.json scripts/seedance-26-proof.ts "$PRISE" "$JOB_PUBLIC" --approve "$EMPREINTE"
```

La deuxième commande enregistre le candidat en local et prépare les affiches responsives pour une ouverture. Un emplacement occupé ou une empreinte modifiée bloque l’ajout. Relire le diff, vérifier la fiche dans chaque langue, les tailles affichées, la lecture, les liens de reprise et la galerie avant toute livraison. Les [règles de diffusion](../../engineering/media-delivery.md) s’appliquent séparément aux rendus vidéo.

## MCP, plugin et Studio

Le catalogue partagé utilise `seedance-2-6`. Le serveur renvoie les modes, les conseils, la fiche du modèle, la galerie Seedance et le guide de BytePlus. La version Flash reste indépendante. Le budget texte fonctionne avec la durée et les paramètres choisis. Pour les opérations avec médias, conserver les références du compte et vérifier le devis sur les fichiers réels.

Après le déploiement Git, vérifier le même commit sur `openai-mcp.maxvideoai.com`. Contrôler `list_models`, `get_model_details`, `recommend_models` et un budget texte en lecture seule. La découverte et un budget ne lancent aucun rendu.

## Validation

```sh
pnpm model:registry:check
pnpm model:launch-assets:check
pnpm --prefix frontend run media:public-renditions:check
pnpm pricing:public-baseline
pnpm mcp:client:check
pnpm --prefix frontend run seo:check
pnpm --prefix frontend run i18n:check
git diff --check
```

Vérifier le rendu HTML, les formulaires, la navigation et les URL EN, FR et ES avant diffusion. Suivre la [procédure GitHub et Vercel](../../deployment/github-vercel.md). Après la mise en ligne, contrôler les deux domaines, les lecteurs anonymes, les liens canoniques, les sitemaps et les extraits de prompts de la galerie.
