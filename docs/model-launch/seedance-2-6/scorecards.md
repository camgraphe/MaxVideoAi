# Grilles de revue de Seedance 2.6 et Flash

Les commandes ci-dessous fonctionnent hors ligne. Elles ne lancent aucune génération. Chaque variante dispose d’un dossier privé indépendant. Aucun résultat de 2.5, d’une autre variante, d’une campagne ou d’un comparatif tiers ne remplit ces grilles.

## Note éditoriale de la version standard

Le 19 décembre, la rédaction a fixé la note de lancement de Seedance 2.6 à **9,2 sur 10**. Le catalogue, les comparatifs, les benchmarks et le sélecteur de modèles utilisent cette note via `editorialOverall` et `resolvePublishedOverall`. Les onze critères et leurs sources figurent dans [le dossier d’évaluation](../../../data/benchmarks/seedance-2-6-evidence.v1.json). Les cinq tests livrés et les quatre nouveaux films originaux fournissent les observations. Les onze évaluations du 18 décembre restent inchangées. La moyenne technique de la fidélité, du mouvement et de la cohérence reste à 8,6 sur 10 dans `technicalMean`. Les temps de production de ces essais ne constituent pas une mesure de la latence du service.

Conserver le protocole complet ci-dessous pour les futures campagnes de mesure. Le présent relevé ne remplit pas les cases manquantes du protocole et ne déclenche aucune reprise. L’index refuse une seconde inscription du même modèle. Une révision ultérieure doit donc faire évoluer ensemble la ligne et ses preuves. Flash demeure séparé.

## Préparer les deux dossiers

Depuis la racine du dépôt, initialiser uniquement les dossiers absents. La commande refuse un répertoire sous Git et conserve tout fichier de collecte existant.

```sh
REVIEWS="$HOME/MaxVideoAI-reviews/seedance-26"
pnpm exec tsx --tsconfig frontend/tsconfig.json scripts/seedance-26-score.ts init seedance-2-6 "$REVIEWS/standard"
pnpm exec tsx --tsconfig frontend/tsconfig.json scripts/seedance-26-score.ts init seedance-2-6-flash "$REVIEWS/flash"
```

Chaque `review.json` contient la version exacte, les réglages, le budget, les empreintes des prompts attendus, huit fiches de collecte et onze appréciations vierges. Conserver les originaux et la collecte dans ce dossier. N’y inscrire aucune clé, adresse, URL signée, donnée de compte ou référence personnelle.

## Protocole avant génération

Le [plan de revue](score-plan.json) associe chaque prise par son `id` au champ `promptPack` de la [méthode 1.1.0](../../../data/benchmarks/benchmark-methodology.v1.json). La page locale de préparation utilise ces mêmes textes. Conserver le texte anglais exact, avec sa ponctuation, sans traduction, préfixe, amélioration automatique ou instruction ajoutée. Appliquer les mêmes réglages aux deux variantes, en alternant les prises correspondantes pour limiter l’effet de file d’attente. Utiliser le mode texte vers vidéo, 5 s, 16:9, 720p, 24 i/s, son activé, sans image ni autre référence.

| Variante | ID ModelArk | Devis client par prise | Devis client pour huit | LIST estimé pour huit |
| --- | --- | ---: | ---: | ---: |
| Standard | `dreamina-seedance-2-6-261215` | 2,53 USD | 20,24 USD | 10,1088 USD |
| Flash | `dreamina-seedance-2-6-flash-261215` | 0,82 USD | 6,56 USD | 4,0608 USD |

Ces montants au 18 décembre 2026 excluent les reprises. Le devis provient des [cellules client](../../../frontend/config/seedance-26-customer-tariffs.ts). Le [tarif LIST](https://console.byteplus.com/ark/region%3Aap-southeast-1/docs/model-pricing) s’applique à une estimation de 1280 × 720 × 24 × 5 ÷ 1024 = 108 000 jetons par prise. La collecte recalcule ce montant à partir des jetons réellement renvoyés. Seule la facture du fournisseur peut confirmer le montant facturé. Un devis différent nécessite de revoir le protocole et la grille tarifaire. Les prix de l’outil de prévisualisation admin ne remplacent pas le devis client.

## Collecter les preuves

1. Dans la Gallery Rail de Créer, sur le compte Camgraph, retrouver le premier résultat livré pour chaque prompt. Conserver les échecs et les reprises dans le décompte. Ne pas sélectionner la plus belle prise. Enregistrer le MP4 original sous `<id>.mp4`, par exemple `hands-object.mp4`, à côté du bon `review.json`. Une capture de la page, une vignette, une version remontée ou un aperçu compressé ne permettent pas cette revue.
2. Recopier dans `samples[].receipt` les informations contrôlées auprès du job et du devis. Vérifier `modelId`, puis calculer `promptSha256` sur les octets UTF-8 du texte réellement envoyé, sans saut de ligne ajouté. Pour `videoSha256`, calculer l’empreinte sur le fichier original récupéré. Exemple local avec `shasum -a 256 hands-object.mp4`. Confronter les empreintes et le contenu du job. L’empreinte attendue ne prouve pas l’envoi.
3. Renseigner `submittedAt` et `deliveredAt` en UTC ISO 8601 avec le suffixe Z, à la seconde ou à la milliseconde. Indiquer `customerCents` du devis client et `completionTokens` du champ fournisseur `usage.completion_tokens`. Saisir `retryCount` et `failureCount` vérifiés, y compris les zéros. Une mesure absente reste vide et bloque la projection.
4. Regarder les huit originaux avec le son. Renseigner pour chacun `observedAtSec` entre 0 inclus et 5 exclu et une `observation` factuelle. Cocher `watchedOriginal` après visionnage. Contrôler les points de la colonne `review`. Le dialogue et le découpage en trois plans évaluent la réponse au prompt. L’intégration n’expose aucun sélecteur dédié à la synchronisation labiale ou au découpage. Une coupe manquée peut se constater à l’écran. Sans observation directe, laisser le critère vide.
5. Pour chaque critère, saisir `score`, `confidence` et une justification `rationale` directement liée aux prises listées sous `sourceIds`. Les observations et justifications distinctes comportent 20 à 800 caractères. Seules les justifications anonymisées rejoindront le dossier de preuves du dépôt. Relire le contenu avant validation.

### Écart documenté pour la lisibilité

Pour la 2.6 standard, deux essais du prompt inchangé `product-text` ont été refusés au contrôle du son généré et recrédités. Vérifier les deux codes `seedance_output_audio_blocked` et leurs deux reçus de remboursement. La première livraison de la seule épreuve visuelle de typographie peut être faite sans audio, en conservant les autres réglages. Indiquer sur cette seule fiche `"audioException": {"code":"seedance_output_audio_blocked","refundedCount":2,"generateAudio":false}` et 2 dans chacun des champs `failureCount` et `retryCount`. La piste audio doit être absente du fichier. Garder `audioException` à `null` pour chaque autre prise, y compris pour le dialogue et pour Flash. La grille signale ce protocole mixte en trois langues. Elle ne constitue pas un comparatif contrôlé avec une autre variante.

## Noter et relire

| Critère | Point à vérifier | Poids dans la moyenne |
| --- | --- | ---: |
| `fidelity` | Respect des actions, objets, cadrages et contraintes | 1/3 |
| `motion` | Mouvement des sujets, contacts et trajectoire de caméra | 1/3 |
| `consistency` | Stabilité des identités, objets, lumières et décors | 1/3 |
| `visualQuality` | Matières, détail, lumière et défauts | 0 |
| `anatomy` | Mains, préhension et visages | 0 |
| `textRendering` | Orthographe des deux lignes et stabilité | 0 |
| `lipsyncQuality` | Parole audible, rythme et lèvres | 0 |
| `sequencingQuality` | Coupes demandées, ordre et continuité | 0 |
| `controllability` | Cadrage, caméra fixe puis travelling | 0 |
| `speedStability` | Huit délais de livraison, échecs et reprises | 0 |
| `pricing` | Utilité des prises au devis client à format égal | 0 |

La méthode situe les défauts majeurs à 2, les usages possibles avec limites à 5, un résultat solide à 8 et un comportement exceptionnel à 10. L’index exige une note positive sur 10, avec une décimale au maximum. Aucun zéro de substitution. Le protocole de mesure calcule la moyenne technique au dixième. L’attribution d’une note éditoriale de lancement se fait séparément. Le comparatif avec audio expose dix critères, la valeur au prix client reste dans le classement à onze critères.

La confiance `low` s’impose avec une seule prise source ou pour la vitesse. Plusieurs observations concordantes permettent `medium`. Ce petit échantillon ne permet aucune conclusion sur les autres formats, l’image vers vidéo ou la latence en production. La médiane et le P90 du service exigent 30 tâches terminées et 5 utilisateurs distincts sur 30 jours.

Saisir `evaluationDate` au format AAAA-MM-JJ et les pseudonymes dans `evaluator` et `reviewer`. Si une seule personne a réalisé les deux contrôles, indiquer le même pseudonyme. Le rapport indique alors que la vérification indépendante reste à faire. Passer `verifiedReceipts` et `approvedForPublication` à `true` après validation des sources, des réglages et de la notation. Ces attestations restent humaines. Le script vérifie la cohérence des champs, les empreintes et les pistes avec `ffprobe`, sans authentifier un compte fournisseur.

## Prévisualiser puis intégrer

Exécuter séparément pour chaque variante. Pour Flash, remplacer le modèle par `seedance-2-6-flash` et le dossier par `"$REVIEWS/flash"`.

```sh
pnpm exec tsx --tsconfig frontend/tsconfig.json scripts/seedance-26-score.ts preview seedance-2-6 "$REVIEWS/standard"
```

La prévisualisation est en lecture seule. Contrôler la ligne, les onze notes, les preuves et les trois textes de transparence. Le registre et sa projection runtime doivent publier la fiche, l’application et le prix de cette variante avant toute intégration. En cas de modèle fermé, la confirmation reste vide. La confirmation change dès que les sources, la collecte ou l’index changent.

Après revue de la sortie, remplacer `EMPREINTE` par la valeur affichée de 64 caractères. Ne pas exécuter dans la CI.

```sh
pnpm exec tsx --tsconfig frontend/tsconfig.json scripts/seedance-26-score.ts apply seedance-2-6 "$REVIEWS/standard" --confirm=EMPREINTE
frontend/node_modules/.bin/tsx --tsconfig frontend/tsconfig.json --test tests/seedance-26-score.test.ts tests/seedance-26-editorial.test.ts tests/benchmark-lab-data.test.ts tests/benchmark-score-review.test.ts
git diff --check
git status --short -- data/benchmarks
```

La commande ajoute localement une seule ligne `editorial-estimated` dans `data/benchmarks/engine-scores.v1.json` et crée son fichier `<modèle>-evidence.v1.json`. Elle refuse un remplacement et conserve les lignes précédentes et historiques. Refaire la prévisualisation avant de traiter la seconde variante. Lors de la première revue réelle du pack, réviser aussi la mention des « futurs tests » dans les trois langues de la page de méthodologie. La mise en ligne suit ensuite le circuit habituel de revue du dépôt.
