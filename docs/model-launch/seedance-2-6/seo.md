# Seedance 2.5 et 2.6 dans les résultats de recherche

Revue éditoriale du 18 décembre 2026, avant ouverture publique. Les quatre versions ont chacune leur propre fiche en anglais, français et espagnol. **Le principal risque de concurrence concerne les requêtes sans version**, notamment `seedance 4k`, `seedance flash` et leurs variantes de prix. La 2.5 et la 2.6 proposent toutes deux la 4K. Les deux versions Flash couvrent le 720p. Une séparation technique des URL ne permet pas de prévoir quelle page un moteur choisira.

## Quelle page doit répondre à quelle recherche ?

| Fiche | Tâche à résoudre | Point de repère dans les prompts | Parcours conseillé |
| --- | --- | --- | --- |
| [Seedance 2.5](../../../content/models/fr/seedance-2-5.json) | Préparer une scène longue avec plusieurs références ou finaliser une prise issue du mode Draft | *Hard Bounce*, montage rythmé et continuité entre les plans | Conserver le brouillon natif en 480p et la finalisation en 1080p ou 4K sur la fiche historique |
| [Seedance 2.5 Flash](../../../content/models/fr/seedance-2-5-flash.json) | Retoucher ou prolonger une vidéo, travailler en 480p ou 720p | *Le dernier train*, dialogue en six plans | Conserver les liens vers l’édition et le comparatif 2.5 avec 2.5 Flash |
| [Seedance 2.6](../../../content/models/fr/seedance-2-6.json) | Générer une vidéo en plusieurs plans en un prompt avec des références libres, de 4 à 30 secondes, jusqu’en 4K | Choisir le point de coupe, conserver un repère de mouvement et raccorder le son | Choisir le mode de départ, adapter un prompt, vérifier le devis |
| [Seedance 2.6 Flash](../../../content/models/fr/seedance-2-6-flash.json) | Comparer deux débuts de vidéo verticale en 1080p | Parapluie à 0,8 ou 2,8 secondes, reflet qui danse dans le métro et salut du clown devant sa fille | Comparer la première seconde en 9:16 et le prix des variantes avant de lancer les prises |

Les usages mis en avant sont des choix éditoriaux. La 2.6 accepte aussi le 9:16 et la 2.6 Flash accepte aussi le 16:9. Les prompts à essayer restent distincts des films réellement rendus. Les [prises prévues dans Camgraph](creative.json) devront être examinées individuellement avant publication. Le protocole commun de la boxeuse permet de comparer deux sorties à réglages identiques sans anticiper de vainqueur.

## Sources de la fiche standard

La [fiche BytePlus](https://ai.byteplus.com/ark/region%3Aap-southeast-1/model/detail?Id=dreamina-seedance-2-6) identifie le modèle. Le [guide de génération et de montage](https://ai.byteplus.com/ark/region%3Aap-southeast-1/docs/seedance-2-5-and-2-6) couvre les entrées, la durée et les résolutions. Les [tarifs fournisseur](https://ai.byteplus.com/ark/region%3Aap-southeast-1/docs/model-pricing?lang=en) servent à contrôler la grille interne. Les devis affichés au client viennent du moteur de prix de MaxVideoAI. Les capacités affichées sur le site restent limitées aux commandes effectivement proposées par son interface.

L’[évaluation éditoriale](scorecards.md) est liée depuis les trois fiches. Le guide de prompt montre les quatre repères de *La Noyée*. Les films donnent accès à leurs propres instructions et paramètres. Le texte de la fiche explique comment diriger les séquences.

## Titres et liens

Le tableau reprend les mots distinctifs des titres dans chaque langue. Le H1 de chaque fiche reste le nom complet du modèle. La route lit `decision.meta` en priorité et conserve les mêmes titre et description dans `seo`.

| Version | Anglais | Français | Espagnol |
| --- | --- | --- | --- |
| 2.5 | AI Video Generator · 30s, 1080p, 4K & Audio | Générateur vidéo IA · 30 s, 1080p, 4K et audio | Generador de video IA · 30 s, 1080p, 4K y audio |
| 2.5 Flash | AI Video Generator & Editing | Génération et retouche vidéo IA | Generación y edición de video IA |
| 2.6 | Multi-Shot AI Video Generator up to 4K | Vidéo IA en plusieurs plans jusqu’en 4K | Video con IA de varios planos hasta en 4K |
| 2.6 Flash | Vertical AI Video in 1080p | Vidéo verticale IA en 1080p | Video vertical con IA en 1080p |

| Langue | Fiche avec son propre canonical | Galerie de famille | Prix de la version |
| --- | --- | --- | --- |
| EN | `/models/{slug}` | `/examples/seedance` | `/pricing#{slug}-pricing` |
| FR | `/fr/modeles/{slug}` | `/fr/galerie/seedance` | `/fr/tarifs#{slug}-pricing` |
| ES | `/es/modelos/{slug}` | `/es/galeria/seedance` | `/es/precios#{slug}-pricing` |

Les quatre slugs sont `seedance-2-5`, `seedance-2-5-flash`, `seedance-2-6` et `seedance-2-6-flash`. Les liens de langue restent sur la même version. Le lien `x-default` pointe sur l’anglais de cette version. Le bouton de création utilise `/app?engine={slug}`. Ne pas rediriger la 2.5 vers la 2.6 ou réutiliser sa vidéo comme démonstration de la nouvelle version.

Chaque fiche propose Créer, Animer, Première et dernière image, Références, Modifier et Prolonger. Les six liens de création et leurs équivalents Milo gardent la version de départ. Le modèle général 2.5 garde ses contenus sur le mode Draft. La 2.5 Flash reste identifiable par ses options de retouche en 480p et 720p. La fiche 2.6 explique comment diriger plusieurs plans dans un seul prompt. Les indications de temps guident la génération. Seule la durée totale se règle dans le générateur. La fiche Flash traite les ouvertures verticales.

Sur la 2.6, le haut de page, les six modes, les conseils, les légendes, le catalogue et les questions présentent ce que l’utilisateur peut obtenir et les réglages à choisir. Les références guident l’apparence ou le mouvement, tandis que la première image fixe la composition d’ouverture. Les sources montrées doivent correspondre aux fichiers réellement fournis. Les textes alternatifs continuent à décrire les images pour les lecteurs d’écran.

Dans `prompting.tabs`, `triggerLabel` présente le geste à apprendre. Le titre du film et le prompt détaillé restent dans la fenêtre ouverte. Quand ce champ est absent, le bouton garde le titre existant. Les identifiants, les textes soumis et les titres des films du carnet de réalisation ne dépendent pas de ce libellé.

La langue de la fiche détermine celle des instructions écrites. Pour les nouvelles prises de la 2.6, conserver les répliques en anglais dans les trois langues. Le film du voilier déjà tourné garde son dialogue français et son prompt d’origine. Un remontage de deux fichiers ne constitue pas un exemple de génération en un seul prompt.

Comme les fiches [Seedance 2.5 et FLUX 3 Max](../../engineering/cinematic-model-pages.md#closing-a-cinematic-video-page), les deux nouvelles pages proposent trois choix illustrés après les tarifs. La première carte de 2.6 renvoie au mode Draft de 2.5. La première carte de 2.6 Flash renvoie aux outils de modification de 2.5 Flash. Les deux fiches proposent HappyWan pour dépasser 30 secondes. Chaque image appartient au modèle proposé, via [le registre des illustrations](../../../frontend/app/%28localized%29/%5Blocale%5D/%28marketing%29/models/%5Bslug%5D/_lib/model-page-cinematic-discovery.ts). Les liens entre nouvelles versions dépendent de leur ouverture. Aucun lien entre 2.6 et 2.6 Flash n’est inscrit en dur dans le contenu.

## Accès depuis le site

Le menu cinéma place les versions ouvertes au début des modèles vidéo sur ordinateur et mobile. Le pied de page reprend ces destinations. Le menu classique fait remonter les versions ouvertes sans allonger ses deux colonnes. Les modèles déplacés restent dans la section complémentaire. Son pied de page garde dix modèles. Les deux fiches 2.5 gardent leurs propres liens. Un lien contextuel supplémentaire apparaît vers la 2.6 une fois sa fiche ouverte.

La page d’accueil et le répertoire des comparatifs dirigent vers la fiche standard tant que son badge de nouveauté est actif. Les anciennes démonstrations restent attribuées à leur version d’origine. La galerie montre un extrait du prompt original sur les onze vignettes. Le lecteur garde les titres en anglais quelle que soit la langue de la galerie. Trois liens pédagogiques expliquent le montage en plusieurs plans, les quatre références et l’arrêt sur image. Chacun dépend de la présence du film et de son prompt sur la page courante. Seules les trois fiches validées dans Video SEO sont éligibles au sitemap des pages vidéo.

| Réglage local | Menu, catalogue et grille de prix | Entrée éditoriale |
| --- | --- | --- |
| `closed` | Aucune nouvelle destination | Les sélections existantes sont conservées |
| `standard` | 2.6 uniquement | Vidéo en plusieurs plans avec références jusqu’en 4K |
| `both` | 2.6 et 2.6 Flash | Vidéo en plusieurs plans et deux ouvertures verticales à comparer |

Le catalogue affiche une flèche quand aucune note n’est disponible. Vérifier les liens de prix en partant de la fiche dans chaque langue, y compris si le tableau se charge après la navigation. La ligne choisie doit être visible sous l’en-tête. Un retour arrière ou un défilement volontaire garde la priorité.

## Vérification au lancement

1. Rejouer les tests ci-dessous à chaque état du [plan de publication](README.md). Ils couvrent les destinations potentielles des fiches fermées et le maintien des anciennes versions. L’existence d’un fichier local ne vaut pas ouverture de la route.
2. Après chaque mise en ligne, vérifier sans session les douze destinations. Attendre une réponse 200 et le bon canonical pour chaque version publiée. Une version fermée doit rester absente des pages indexables, du sitemap et des liens de création. Distinguer strictement la mention historique de 2.5 Flash de l’ouverture de 2.6 Flash.
3. Vérifier les prix dans Créer avant annonce. Contrôler la même version dans le titre, le H1, le JSON-LD, le modèle présélectionné et les liens de galerie. Pour chaque film, vérifier le prompt soumis, les réglages, le lecteur et le lien de reprise. Réserver les scores et indications de rapidité aux mesures disponibles.

```sh
frontend/node_modules/.bin/tsx --tsconfig frontend/tsconfig.json --test tests/seedance-26-search-intent.test.ts tests/seedance-26-gallery.test.ts tests/model-seo-signals.test.ts tests/seedance-2-5-marketing-page.test.ts tests/seedance-2-5-flash-marketing.test.ts
```

## Vérifier si une version en remplace une autre dans les résultats

Cette revue ne mesure aucun effet sur le trafic. Conserver un relevé avant ouverture, puis examiner les premières données complètes à J+1 et J+7. Après réexploration, comparer des fenêtres de 28 jours complets avec le même pays, le même appareil et les mêmes jours de semaine. Séparer la période où seule la 2.6 standard est ouverte de celle où les deux versions sont accessibles.

- Croiser **requête et page d’entrée**. Isoler d’abord les requêtes contenant une version suivie de Flash, puis celles de la version standard. Traiter les recherches comparant deux versions dans un groupe à part. Exclure les termes comme `Wan 2.6 vs Seedance 2.5` du groupe 2.6.
- Pour chaque groupe, suivre impressions, clics, CTR et position moyenne par URL et pour la famille. Garder à part la galerie, les films, les comparatifs, les requêtes sans version et les questions de prix.
- Si une requête 2.5 avec Draft se déplace durablement vers la 2.6 et que les clics totaux du groupe reculent, examiner les résultats réels, la demande et les liens internes. Renforcer d’abord le lien vers la fonction recherchée. Une fluctuation de position ou le partage de requêtes génériques ne suffit pas à conclure à une perte.
- Pour les réponses d’assistants, relever séparément la question, la date, la langue, le lien effectivement cité et la version décrite. Une mention sans URL ne permet pas d’attribuer une visite.
