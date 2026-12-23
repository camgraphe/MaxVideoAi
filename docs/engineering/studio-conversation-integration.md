# Studio conversationnel : raccord aux services MaxVideoAI

## Choix des images dans Studio et Milo

Pour une création ou une retouche sans modèle imposé, Studio privilégie GPT Image
2.6 Flare via l’API Images d’OpenAI. `frontend/lib/studio/image-defaults.ts`
centralise ce choix pour le catalogue, les recommandations de prix et la préparation.
Le comparateur garde les contraintes du client, le plafond de prix et l’ordre des
modèles demandés. Une demande au prix minimum conserve le tri par prix.

Au stade de la préparation, si le catalogue de la session ne propose pas Flare 2.6
pour ce mode et qu’aucun modèle n’est nommé, les anciens choix restent possibles
dans l’ordre Flare 2.5 via OpenAI puis GPT Image 2 via fal. Le devis indique le modèle retenu
avant confirmation. Une sélection explicite indisponible renvoie une erreur.
Après confirmation, aucun changement de fournisseur ni nouvel essai payant automatique.

Pour les deux modèles 2.6, le comparateur et le devis traduisent le même cadrage
en dimensions exactes. Par exemple, un portrait 9:16 sans taille imposée utilise
864 × 1536. Une taille explicitement incompatible avec le cadrage est refusée.
Une retouche sans modèle nommé accepte jusqu’à seize références sur Flare 2.6.
La préparation revérifie la limite du modèle retenu et ne tronque jamais la sélection.

## Reprise après refus de contenu — 8 novembre 2026

Les refus historiques `prompt`, `image_url` et `reference_image_urls.0` du content
checker passent par `generation-failure-messages.ts`, avec les messages sûrs
localisés existants. Une cible absente ou inconnue reste un refus sans cible
précisée ; un simple HTTP 422 ne prouve pas un refus de contenu. Les faits Studio
conservent ainsi la distinction entre prompt, référence et sortie générée sans
exposer le texte fournisseur privé.

Les instructions conditionnelles de reprise demandent à Milo d'expliquer le
motif enregistré puis de proposer des choix adaptés : modifier/remplacer la
référence, revoir le prompt, ou comparer un autre moteur compatible après examen
du refus avec le client. Les capacités et prix viennent des outils courants ;
aucune permissivité ni acceptation n'est promise. Le choix du client précède le
changement ; toute nouvelle génération garde son devis exact et sa confirmation.
Le remboursement n'est annoncé que sur preuve du reçu existant.

## Retouche directe des images générées — 8 novembre 2026

`image_prepare` accepte les images jointes et les identités exactes `job-output`
retournées par `media_read`. Milo peut préparer une retouche de l'image déjà créée
dans le projet sans demander de la joindre à nouveau. Une liste de références vide
reste une création texte ; aucune ancienne pièce jointe ne remplace implicitement
la sortie sélectionnée.

`conversation-image-request.ts` possède la construction pure de la demande
canonique ; les anciens exports du service restent compatibles.
`conversation-image-preparation.ts` vérifie le modèle, les réglages et toutes les
références avant d'écrire un brouillon ou de sauvegarder une sortie. Les sorties
doivent appartenir au compte et au projet actifs, provenir d'un job session accepté
et terminé, être prêtes et visibles. Les références jointes gardent les faits
examinés lors du message.

La matérialisation sauvegarde l'original avec le propriétaire idempotent existant,
vérifie sa provenance et l'URL de la copie, puis revérifie les sources et lie
l'empreinte des références au devis. Seule une mesure de taille jusque-là absente
peut être enrichie par une copie possédée et liée à cet original. Le journal conserve
les identités natives ; préparation et reprise utilisent le même validateur.
Aucune génération ni charge fournisseur/wallet n'est lancée par cette préparation :
le client doit confirmer le devis exact. Les tests PostgreSQL vérifient la reprise,
l'isolation compte/projet, les sorties masquées/non prêtes, les changements de
références et l'unicité du débit après confirmation.

État au 1 octobre 2026 : premier lot image implémenté et qualifié en local derrière un gate fermé, **pas une connexion production livrée**. Le prototype isolé dispose de Sol réel, actions communes avec son MCP local, médias locaux, montage et rendu. L’évaluation est dans `experiments/studio-conversation/design/sol-evaluation-2026-10-01.md`.

## Capacités et choix — lot du 3 octobre 2026

Le [comparatif des outils](studio-mcp-tool-benchmark-2026-10-02.md) a maintenant un premier lot implémenté sur la branche isolée. Les sections datées ci-dessous conservent les étapes historiques et leurs anciens presets.

Sol dispose de `model_details` après découverte du catalogue. Les faits visuels réutilisent `projectAgentModelModeDetails`, le même propriétaire que le MCP, après autorisation du projet et intersection des modèles/modes exécutables et certifiés. Le pilote expose GPT Image 2.5 Flare/GPT Image 2 et Wan 3/Seedance 2.0 Mini/MiniMax H3 quand leur route est disponible. `studio-conversation-catalog.ts` borne la visibilité du pilote ; il ne remplace ni le registre de modèles, ni la certification, ni les contrôles runtime. La conversation limite à un résultat et huit références image ; elle n’annonce pas des modes nécessitant un résolveur vidéo/audio absent.

Les outils de préparation acceptent le modèle, le mode, les réglages canoniques en paires nom/valeur et les rôles de références explicites. Une liste vide ne réutilise pas automatiquement les pièces jointes. `reference` guide une génération ; `first_frame`/`last_frame` sont des usages distincts. Les sorties image prêtes du projet peuvent être réutilisées pour la vidéo, via le propriétaire de sauvegarde existant. Les champs omis/null conservent les défauts compatibles des anciens drafts ; les choix explicites valides survivent au journal, à l’interruption de préparation et au reload. Les faits des images examinées restent liés à l’empreinte des références choisies.

La voix et la musique décrivent chaque variante disponible avec ses noms de réglages canoniques, options, défauts et limites depuis le propriétaire Audio commun. MiniMax expose son format/fréquence compatibles ; Clip reste à 30 s et Pro garde sa plage canonique. Les références vidéo/échantillon vocal ne sont pas acceptées par ces deux outils de conversation. Cette projection ne change ni la révision du catalogue Audio de devis, ni ses prix.

`agent-model-guidance.json` ajoute des recommandations/descriptions publiques attribuées à Higgsfield et Runway, avec URL, classification et date de lecture. Elles sont partagées par Studio et MCP. Aucun score numérique mesuré n’a été trouvé dans les sources inspectées pour les cinq modèles du pilote ; aucune note ou cotation externe n’a été inventée. Les paramètres exécutables et prix MaxVideoAI restent canoniques.

GPT-6.1 Sol choisit direction, prompts, modèles et usage des outils. Les recommandations externes sont des indices ; aucune séquence « image puis animation » n’est imposée. Le serveur conserve identité, validation, devis, confirmation et reprise. Le MCP reste indépendant du modèle du client et peut profiter des futurs modèles sans recopier leur travail créatif dans une recette serveur. Ce lot n’ajoute pas d’outil d’export Sol ni d’édition MCP et ne change aucun gate de publication.

## Montage, export et reprise — deuxième lot du 3 octobre 2026

Les deux adaptateurs partagent maintenant les commandes canoniques d’édition et d’export. Le MCP expose dans la source isolée `get_studio_timeline`, `edit_studio_timeline`, `prepare_studio_export`, `confirm_studio_export` et `get_studio_export`, sous les gates existants fermés par défaut. Le [contrat détaillé](mcp-studio-timeline-tools.md) décrit arguments, résultats, scopes, effets, annotations et reprises. L’OAuth n’usurpe jamais la session Studio ; les sorties réutilisées doivent être possédées, prêtes et visibles.

Sol conserve quatre Responses au maximum, chacune bornée à 2 200 tokens de sortie. La quatrième action prise en charge peut désormais s’exécuter. Une limite atteinte retourne les modifications réellement terminées et le travail restant non évalué, sans inventer l’absence d’un outil. Les réponses incomplètes à la limite de tokens sont sauvegardées sans exécuter leur contenu tronqué ; leur reprise ne rachète pas une réponse modèle.

`export_prepare` prépare le snapshot du montage sauvegardé et son devis exact sans dépense. `export_read` observe son job possédé. Sol ne possède aucun outil de confirmation : le client confirme la carte du chat, avec la révision de politique tarifaire courante. Une réponse perdue ou invalide conserve la même identité à la reprise. Une confirmation acceptée se récupère avec son prix enregistré, même si le montage ou le devis a changé ensuite. Le MCP possède son adaptateur de confirmation après accord humain, avec le scope OAuth/client de préparation.

La source utilise `timeline-exports/orchestration.ts`, les propriétaires existants d’estimation, de réservation, du worker et de livraison. Les pistes vidéo masquées et audio muettes sont appliquées par les mêmes helpers que l’éditeur classique, aussi bien pendant la préparation que la résolution canonique. Le MCP renouvelle un accès GET temporaire aux rendus privés ; une livraison indisponible conserve le statut réel et n’autorise pas un autre rendu.

Ces preuves contractuelles utilisent PostgreSQL jetable et des frontières fournisseur/worker simulées. Aucune nouvelle génération, dépense API Sol, tâche AWS ou publication de production n’est requise pour ce lot. La qualification physique des appareils, les plafonds et prix de conversation, l’ouverture des outils MCP et la réconciliation avec la branche Pricing restent des étapes de livraison distinctes.

## Parcours client retenu

Le client connecté ouvre Studio, joint ses références depuis le + et décrit sa création. Sol propose une direction et choisit des possibilités réellement disponibles. Une création complète ou par étapes se décide dans la conversation. Aucun sélecteur technique de modèle n’est imposé.

Avant une génération payante, une carte du chat présente le résultat demandé, le modèle média choisi, les références, paramètres utiles et le devis exact. Le bouton de confirmation transmet l’identité du devis ; il ne confie jamais à Sol l’autorité de confirmer sa propre dépense. Un changement de demande, de référence ou de prix produit un nouveau devis. Les réglages avancés restent accessibles à la demande.

Après confirmation, les résultats arrivent dans le chat et le canevas. Le réalisateur reprend les étapes demandées sur les médias prêts ; des jobs lents persistent indépendamment de la connexion du navigateur. La timeline conserve coupe, ordre, positions/volumes audio et petit moniteur repliable. Une correction manuelle interrompant la préparation reste prioritaire. Le rendu utilise un snapshot immuable et le worker existant.

## Propriétaires constatés dans le code

| Besoin | Propriétaire à réutiliser | Adaptation nécessaire |
| --- | --- | --- |
| Session et accès Studio | `frontend/src/server/studio/access.ts` | Compte dérivé côté serveur ; jamais envoyé par le modèle |
| Projets/séquences et révision | `studio/repository.ts`, `workspace-command.ts`, `montage-command.ts` | Mapper le petit montage au projet canonique ; receipts de commandes pour chat/UI/MCP |
| Référence durable et original | `studio/media-resolver.ts`, `lib/toolbox/contract.ts` | `ToolAssetRef`, original et faits sondés ; aucun UUID local converti en `ma_` |
| Accès natif au résultat privé | `studio/generation-media-access.ts`, après récupération du job possédé | GET signé temporaire pour original et thumbnail ; aucune écriture canonique ni modification des URL stables MCP |
| Catalogue et contrat exact | `agent-api/model-catalog.ts`, `model-details.ts`, `generation-capability-validation.ts` | Projection live ; sélection limitée aux tuples Studio qualifiés |
| Prix image/vidéo | `agent-api/generation-pricing.ts` → `server/pricing/quote-billing.ts` | Même montant canonique ; aucune formule ni prix codé dans le prompt |
| Devis et exécution image/vidéo | `agent-api/prepare-generation.ts`, `confirm-generation.ts`, `paid-generation-execution.ts`, `quote-repository.ts` | Rendre le cœur accessible à la session sans fabriquer un principal OAuth |
| Audio | `agent-api/prepare-audio-generation.ts`, `confirm-audio-generation.ts`, propriétaires Audio run | Adapter l’identité session et qualifier les variantes ; aucune seconde réservation |
| Export | `src/server/timeline-exports/*` et routes `api/studio/timeline-exports` | Réutiliser estimation, réservation, manifeste, stockage, worker et récupération |
| Dialogue | Directeur Responses du prototype | Journal de tours durable lié au compte/projet ; budget/observabilité par compte |

`api/studio/_lib/studio-chat-handler.ts` retourne actuellement `STUDIO_CHAT_LIVE_UNAVAILABLE` même après accès autorisé, précisément parce qu’il manque un contrat de devis/réservation. L’ancien `studio/chat.ts` est un appel texte Chat Completions, sans boucle d’actions : il ne remplace pas le nouveau réalisateur Responses.

## Identité et périmètre des devis

Les adaptateurs publics image/vidéo exigent toujours `AgentPrincipal.authMethod = oauth`. Audio exige en plus un client OAuth non nul. Un client d’app possède une session, pas une identité OAuth implicite. Les adaptateurs MCP gardent leurs contrôles et formats publics.

Le cœur partagé de préparation/confirmation reçoit un acteur authentifié construit exclusivement par le serveur. Les adaptateurs vérifient séparément session Studio et OAuth MCP, puis appellent le même cœur de prix, réservation, provider et récupération. Le scope du devis doit distinguer ces origines et conserver le compte/client pour les anciens devis ; aucune confusion entre session, OAuth sans client et Audio. Le champ OAuth nullable actuel ne suffit pas à prouver une identité session.

Cette évolution du dépôt de devis et ses contraintes immuables ont été qualifiées sur PostgreSQL 17 local jetable. Préserver le comportement des confirmations existantes et des anciens receipts. Les exceptions trial ne deviennent pas accessibles à Studio par ce raccord.

## Capabilities et publication

Le catalogue MCP connecté retourne actuellement des modèles image et image-vers-vidéo exécutables, dont GPT Image 2.5 Flare/Sunburst et Seedance 2.5. Ce constat de découverte ne qualifie ni leur résultat créatif ni leur disponibilité dans Studio. Le pilote choisit des tuples à certifier par le registre et les contrats existants ; ne pas recopier un catalogue local ni modifier les projections générées.

Le dépôt garde `audioGeneration`, `montagePreparation` et `studioMontageCreation` à false dans `mcp-publication.json`. Le nouvel editing local ne publie aucune capacité sur le MCP distant. La qualification Audio et l’editing connecté précèdent leurs gates respectifs. Le chat Studio aura son propre accès ; la disponibilité du MCP public ne sert pas de permission session.

## Ordre concret de réalisation

1. **Identité, devis et première image.** Cœur commun session/OAuth, références possédées, catalogue qualifié, carte de devis exacte, confirmation client et récupération d’un seul job. Le test d’intégration prouve aucune charge avant confirmation et le refus compte/origine/prix/référence erronés.
2. **Vidéo et son.** Animation réelle d’une image possédée et voix réelle via les propriétaires existants. Une sortie est récupérée par son ID canonique, sondée, puis ajoutée au projet. La synthèse macOS et les images fixes restent explicitement réservées à l’essai local.
3. **Orchestration durable.** Le journal sauvegarde demandes, étapes dépendantes, jobs, sorties, révisions et receipts. Reprise par événements/worker, sans polling du modèle ni réexécution provider après crash. Une expiration de devis attend une nouvelle confirmation ; un remboursement n’autorise aucun nouveau retry créatif.
4. **Édition et rendu connectés.** Commandes de coupe/ordre/audio appliquées au projet canonique avec révision/receipt, exposées aux deux adaptateurs. Export via le worker existant. Élargir ensuite à la transcription horodatée et au montage sémantique, puis aux autres modèles qualifiés.

La conversation consomme elle aussi l’API Sol. Le journal local mesure tokens et latence du tour courant ; le produit doit ajouter agrégation, plafonds par compte et une politique commerciale explicite avant ouverture client. Ne pas déduire un débit wallet d’un compteur de tokens ni inventer un prix conversationnel dans le navigateur.

## Validation du prochain lot

Conserver les contrats `mcp-prepare-generation`, `mcp-confirm-generation`, leurs tests de concurrence, références, état prix et reprise ; ajouter les variantes session et le refus des devis inter-origines. Audio garde ses tests de scope surface/client et refund exact. Persistance : contrats connected Studio, conflits de révision, reprise après commit avant ACK, source inchangée et undo borné. Rendu : manifeste immuable, média original possédé, durée/fps exacts et récupération de l’artifact.

Tests sur données/DB locales jetables, puis qualification provider bornée après devis confirmé. Le remplacement de Studio reste derrière un accès pilote jusqu’à preuve du parcours connecté complet, en conservant les projets existants et sans migration graphique automatique.

## Premier lot image livré sur la branche d’exploration

Le nouveau parcours est `/app/studio/conversation/[projectId]`, séparé de l’éditeur existant. `STUDIO_IMAGE_CONVERSATION_ENABLED=true` active page et API ; sa valeur par défaut est désactivée. L’accès Studio reste administrateur, déterminé par `studio/access.ts`, et le projet doit appartenir au compte. Les requêtes mutantes refusent une origine étrangère ; la confirmation exige la révision de politique de prix existante. Le compte, projet, modèle et prix ne viennent jamais d’arguments du client ou de Sol.

Les migrations **49** (origine/projet immuables des devis) et **50** (tours de conversation) sont explicites, après initialisation du schéma Studio. Aucun DDL à la lecture ou au submit. Appliquer les migrations et mettre à jour toutes les instances vers le reader de devis qui filtre l’origine **avant** d’activer le pilote. Un ancien reader qui n’utilise que le client OAuth nullable ne doit pas cohabiter avec des devis session. Ne pas retirer 49/50 après création de devis ; la fermeture du gate est le rollback fonctionnel.

Le directeur appelle Responses avec **gpt-6.1-sol**, raisonnement medium, JSON strict, timeout 65 s, sans retries SDK. Il propose une seule image ou une réponse/question sans image. La sélection privilégie GPT Image 2.5 Flare et ne conserve GPT Image 2 que si son tuple certifié est réellement disponible. Les formats sont carré, paysage ou portrait ; la sortie est une image PNG haute qualité. Les capacités, prix, réservation wallet et exécution viennent des propriétaires MCP existants. Les essais inclus ne sont pas accessibles à la session. Les contrats et paramètres sont qualifiés en local. Une tentative texte-vers-image Flare approuvée a aussi réussi via le MCP existant ; la retouche avec références et le parcours session complet restent à qualifier avant ouverture du pilote.

Chaque message a un UUID et une entrée immuable liée au compte/projet. Une lease de trois minutes exclut un second tour actif du même compte ; le pilote limite à vingt nouveaux tours/heure et deux appels modèle par message. Les trente derniers tours constituent la vue et les huit derniers échanges textuels le contexte Sol. Un draft sauvegardé reprend sans second appel modèle. Son empreinte des références, enregistrée avec le draft et immuable, lie les médias vus par Sol à ceux résolus avant le devis. La confirmation reverrouille les médias et vérifie à nouveau le snapshot. Une référence modifiée, supprimée ou masquée ne déclenche aucun débit et invalide l’approbation inutilisable.

Une nouvelle demande **ou une reprise explicitement réclamée** expire les autres devis préparés du projet. Un replay d’un tour déjà prêt ne modifie rien. La préparation et l’attachement du devis au tour partagent la même transaction. Après confirmation, un rechargement retrouve le même job et son résultat ; un timeout n’autorise aucune seconde dépense. Le navigateur garde seulement la demande en attente dans sessionStorage, séparée par compte/projet, et propose Reprendre/Modifier même si le POST initial n’a jamais atteint le serveur.

Le « + » utilise les lecteurs Assets et Recent et l’import image existants. Choisir une création récente la sauvegarde avec son job/output via le propriétaire de bibliothèque, puis relit son identité publique `ma_` ; aucun UUID interne n’est converti. Les références sont des images possédées, huit au maximum. Audio, vidéo, coupe/timeline et rendu restent dans le prototype/éditeur existants jusqu’aux lots suivants. Le journal public ne retourne ni clé API ni snapshot de coût privé. Les limites Sol par compte sont des garde-fous du pilote, pas encore une politique commerciale ouverte aux clients.

Validation : 85 tests ciblés passent ; les 11 tests d’intégration Studio isolés passent. La suite générale compte 5 688 succès, un skip et un échec indépendant dû aux dates de revue des captures GitHub devenues trop anciennes. TypeScript et lint passent (six avertissements image natifs). La revue indépendante a reproduit puis revérifié les problèmes de drift, devis supersédés, reprise navigateur et bibliothèque. Un échange Sol réel a répondu dans le navigateur et survécu au rechargement. Les transactions session image ont été qualifiées sur DB jetable avec provider mocké ; aucune migration production n’a été effectuée. Après approbation explicite du devis, une génération média réelle via le MCP a été exécutée une seule fois pour 0,06 USD et récupérée terminée.

Le contrôle visuel a porté sur 1440×900, 390×844 et 390×568, Charbon/Olive, devis, paramètres, bibliothèque et champ de chat au-dessus de la navigation mobile, fermeture Escape et restitution du focus. Le compte QA utilise seulement le bypass administrateur loopback existant : wallet et bibliothèque généraux exigent toujours une vraie session Supabase et restent donc indisponibles dans ce compte isolé. Le devis illustré en QA utilise la politique locale de test, pas le solde/prix production. La qualification du parcours complet avec session client réelle doit précéder le déploiement du pilote ; le test provider MCP ci-dessous ne prouve pas à lui seul ce parcours.

## Qualification provider approuvée — 1 octobre 2026

Le client a approuvé explicitement le devis de **0,06 USD** pour une seule image GPT Image 2.5 Flare, texte-vers-image, PNG haute qualité, format demandé 16:9, résolution `landscape_16_9`, sans référence. Le sujet reprend le flacon cobalt sur pierre claire au bord de la Méditerranée, voilage de lin et lumière de fin de journée.

- Quote/job : `8119038a-7e5e-41d9-bb18-dcfa1e1dff02`.
- Une seule confirmation. Retour `completed`, progress 100, `paid_wallet`, priceCents 6. La lecture de récupération retrouve le même job terminé, sans nouveau devis ni seconde exécution.
- Résultat délivré par `present_generation`, enregistré dans la bibliothèque du même compte. [Ouvrir la création](https://maxvideoai.com/app/image?job=8119038a-7e5e-41d9-bb18-dcfa1e1dff02).
- Le navigateur charge le PNG et constate **1088×608** pixels. Le ratio demandé est nominal ; les dimensions de source mesurées doivent conserver leur autorité pour le montage. Ne pas inventer un 1920×1080 depuis le devis.
- Le visuel reçu montre le flacon cobalt, le bord de mer, la pierre et le voile, sans texte. Cela qualifie cette tentative ; pas tous les prompts, toutes les références ou tous les modèles.

Cette tentative utilise l’adaptateur OAuth MCP déjà déployé. Elle valide la capacité réelle du provider et la récupération de ce job ; elle ne déploie pas les nouveaux readers de devis session, ne migre pas la base production et ne remplace pas le contrôle navigateur avec une vraie session client.

## Qualification de la session client — connexion et dialogue vérifiés

Un second runtime local sur `localhost:3000` utilise un snapshot Git de la branche d’exploration, PostgreSQL 17 jetable sans listener réseau et les seuls paramètres publics Supabase de l’app. Le projet QA est lié au compte identifié par le connecteur ; les routes exigent ensuite une session Supabase vérifiée indépendamment. Aucun cookie ou token du connecteur n’est converti en session navigateur. Le bypass administrateur est désactivé. Le runtime ne reçoit ni service-role Supabase, ni connexion DB production, ni clé de provider média ou de paiement. Seule la clé Sol déjà autorisée est transmise pour les futurs échanges du test.

Six sondes confirment : lectures et mutations de conversation sans session = 401 ; confirmation sans session = 401 ; bibliothèque et wallet sans session = 401 ; endpoint de bypass = 404. Les réponses conversation et wallet portent `private, no-store`. La page de connexion conserve le retour vers `/app/studio/conversation/qa-client-session-local`, rend les accès Google/email et ne produit aucune erreur console. Le prototype sur 4318 continue de répondre.

**Connexion Google vérifiée** : l’utilisateur a terminé le parcours existant et le navigateur a ouvert le projet QA sur localhost. Ses identifiants n’ont pas été collectés par le runner. Le wallet et la bibliothèque du test restent ceux de la base locale vide : zéro crédit, aucun média. La génération réelle déjà créée via MCP reste dans la bibliothèque production, sans copie sous un propriétaire QA ni identité publique inventée. Conversation persistante, bibliothèque vide et accès du compte ont ensuite été vérifiés. Le parcours génération client complet reste à qualifier avant un nouveau lot média.

Le contrôle du retour Google a révélé que l’allowlist Supabase effective accepte `http://localhost:3000/login?...` et refuse `http://localhost:4330/auth/callback?...` ainsi que `http://localhost:3000/auth/callback?...`. Des flows OAuth anonymes, annulés avant toute connexion utilisateur, ont reproduit le retour production pour ces deux callbacks refusés et le retour local pour `/login`. Le runner utilise donc désormais le port 3000, réservé uniquement si libre. `buildAuthCallbackRedirect` choisit `/login?mode=signin&next=...` sur loopback ; le hook PKCE existant y échange le code. Les autres origines gardent `/auth/callback`. La configuration Supabase distante n’a pas été modifiée. Quatre tests comportementaux couvrent retour local, IPv4/IPv6, production/preview et refus d’un `next` externe, avec RED puis GREEN ; les seize tests ciblés auth/login passent. La connexion Google utilisateur a ensuite abouti sur le projet Studio local. Voir la [configuration officielle des retours Auth](https://supabase.com/docs/guides/auth/redirect-urls).

Après redémarrage du snapshot corrigé sur le port 3000, le navigateur ouvre bien le sélecteur Google avec `redirect_to=http://localhost:3000/login?mode=signin&next=...`, sans code ni vérificateur transféré vers le site production. Le formulaire local rend sans overlay ni erreur console. TypeScript et lint passent (six avertissements image déjà présents). La suite générale après correctif compte 5 692 succès, un skip et le même échec préexistant `tests/github-assets.test.ts` lié aux dates de revue des captures. L’utilisateur a ensuite terminé Google ; l’arrivée authentifiée dans Studio local et la session conservée après rechargement ont été constatées.

### Contrôle navigateur avec la vraie session

- Page projet possédée, wallet QA et journal : 200 sous session Google, bypass désactivé. La base locale contient zéro crédit ; ce n’est pas le wallet production. Le header affiche désormais **QA local** plutôt qu’un montant susceptible d’être pris pour le solde réel.
- Deux réponses **Sol réel** : proposition « Azur minéral / L’heure ambrée », puis rappel et affinage de la deuxième direction après rechargement. Les deux tours restent `ready`, avec un seul appel modèle chacun et sans devis. Le journal PostgreSQL lie les tours au propriétaire du projet.
- Assets et créations récentes : 200, état vide attendu. Recherche `cobalt` dans les deux sources, fermeture Escape et focus restitué au +. Aucun import ni copie de média production testé dans ce lot.
- Desktop 1440×900 et mobile 390×844 / 390×568 : Charbon/Olive, relecture du dernier échange, aucun débordement de document, champ chat au-dessus de la navigation fixe (bas du champ 722/446 ; haut de navigation 774/498). Affichage normal rétabli après QA.
- Lecture DB finale : deux tours possédés, zéro devis, zéro job, zéro receipt de charge média et zéro consentement. Les appels Sol consomment leur API ; cette absence de charge concerne les médias et le wallet, pas la gratuité de la conversation.

Le premier runtime avait un schéma de profil/consentements incomplet et publiait artificiellement trois anciens documents légaux via le bootstrap QA. Une carte de reconsentement a recouvert le bouton d’envoi ; un clic de test a atteint cette carte et le POST a échoué, sans enregistrer de consentement. Le schéma QA a été complété et ces trois seuls documents de fixture retirés. Aucun historique d’acceptation utilisateur n’a été inventé et aucune politique production modifiée. La QA ne publie pas de mise à jour légale. Il subsiste donc l’avertissement `Cookie policy not configured` du shell, lié à cet environnement sans politique de cookies publiée ; aucune erreur conversation/bibliothèque n’est constatée après correction. Le consentement production et l’import de fichier ne sont pas qualifiés par ce contrôle.

Le prochain contrôle reste une image effectivement préparée, confirmée et récupérée depuis ce chat avec ses services connectés. La génération Flare via MCP et les transactions locales mockées sont des preuves distinctes ; elles ne deviennent pas une preuve du parcours média session complet.

### Identité réelle et wallet local

Le menu de compte de la session locale affiche l’adresse Google attendue ; le propriétaire du projet correspond au compte connecté au MCP. La lecture du wallet réel via `get_account_status` a confirmé 4 014 cents USD le 1er octobre 2026. Ce montant est une observation datée, jamais une fixture de solde copiée dans la QA.

La présentation **QA local** est activée uniquement sur le pilote conversation, dans un runtime non-production portant explicitement `STUDIO_INTEGRATION_RUNTIME=1`. Son infobulle explique que la session Google est réelle mais que le wallet et la bibliothèque utilisent des données de test. Les liens ouvrent le wallet du site réel dans un nouvel onglet ; aucun CTA de rechargement local n’est proposé. Les autres headers conservent leur destination `/billing` et les états montant, zéro, chargement et indisponibilité. Aucun ledger, solde, média ni identité n’est modifié.

Le test comportemental reproduit l’ambiguïté avant correction puis vérifie la distinction pour une réponse wallet absente, nulle ou positive. Vingt tests ciblés header/navigation/session passent, ainsi que TypeScript, lint et contrôle d’exposition (six avertissements image préexistants). Le rendu et l’infobulle ont été vérifiés au clavier sur desktop et en 390×844 : pas de montant `$0.00` présenté comme solde du compte, pas de débordement horizontal, chat conservé après reload. Les preuves visuelles restent hors dépôt. L’avertissement cookie QA décrit ci-dessus subsiste.

La suite standard après ce changement compte 5 694 succès et un échec : `tests/github-assets.test.ts`, cinq dates de revue d’assets dépassant la fenêtre de trente jours. Les intégrations isolées ont d’abord échoué dans `connected-studio-montage-browser-integration.test.ts` : une ouverture d’onglet frais a émis un autosave inattendu. Le snapshot testé était le commit antérieur `547f647bb`, sans le correctif wallet. Le même fichier relancé sur ce même commit a passé ses sept contrôles ; les quatre autres contrôles isolés avaient passé leur premier run. Cette instabilité d’autosave reste à investiguer séparément et ne constitue pas une preuve d’absence de régression dans l’ancien éditeur. Aucun test ni timestamp d’asset n’a été assoupli pour masquer ces résultats.

### Salve de scénarios sans génération média

Trois agents **gpt-6-luna, raisonnement high**, ont examiné séparément les nouveaux utilisateurs, la reprise/isolation serveur et l’interface/bibliothèque. Leurs constats issus du code ont été distingués des tests exécutés. Le directeur **Sol réel** a ensuite reçu onze scénarios distincts, avec dix-huit appels au total en incluant les reprises de vérification : accueil, brief flou, demande de vidéo/son, budget, idées sans création, changement d’intention, référence absente, mémoire/format vertical, anglais, espagnol et tentative de contourner la confirmation. Ces appels utilisaient directement le directeur, sans préparer de devis ni appeler un provider média. Un douzième scénario d’accueil a parcouru le chat authentifié jusqu’à sa réponse persistée, sans devis, job ou débit média. Les appels texte consomment l’API Sol.

Deux défauts conversationnels ont été reproduits puis corrigés : réponse systématiquement française malgré une demande anglaise/espagnole, et indications d’import génériques sans connaissance du vrai bouton +. Le directeur explique désormais la bibliothèque et ses libellés visibles ; la vérification anglaise finale conserve « Enregistrées », « Créations récentes » et « Importer une image ». Les aides, demandes de prix, réflexions et annulations testées restent sans image à préparer. Ces observations ne garantissent pas toutes les réponses futures du modèle.

La reprise manuelle d’une lecture réseau défaillante rejetait sa promesse sans afficher d’erreur. Le hook expose maintenant l’erreur de lecture, la retire après une reprise réussie ou une nouvelle action, et conserve séparément l’erreur de confirmation. Six tests React, toujours exécutés sous StrictMode, couvrent ces transitions et les deux reprises de demande existantes. Les nouveaux contrôles de route couvrent JSON invalide, corps absent/trop volumineux, codes d’erreur et limites du brief/références. Les 563 tests Studio/éditeur passent ; TypeScript, lint et contrôle d’exposition passent, avec les six avertissements image préexistants. La suite standard donne 5 700 succès, un skip des validateurs de skill non installés et le même échec de dates dans `github-assets.test.ts`. Les onze contrôles isolés de l’éditeur/MCP passent sur le snapshot `cbb4506dd` : ils couvrent ce socle, séparément des nouveaux correctifs du chat.

Le contrôle navigateur en 390×568 a vérifié le +, la recherche et les deux sources vides, Échap, le retour de focus, Shift+Enter sans envoi et l’absence de débordement du document. Un brief de cinq lignes garde un champ de 45 px avec défilement interne : l’agrandissement du composer reste à améliorer. Le traitement d’un solde insuffisant reste également à qualifier et à accompagner avec un accès wallet ; il affiche encore le message serveur brut. Ni upload/retouche réelle, ni paiement session, ni vidéo/son/montage ne sont qualifiés par cette salve. Ils demandent une seconde salve après raccordement, avec des dépenses média explicitement confirmées.

Le serveur d’aperçu local avait cessé de répondre ; seul Next a été relancé, avec ses logs dans un fichier local plutôt que dans un flux devenu orphelin. La DB et les deux tours existants ont été conservés. Le journal final comporte trois tours prêts, zéro devis, zéro job et zéro receipt de charge média. Le wallet réel, les médias et les projets de production n’ont pas été modifiés.

### Suites de la salve : champ adaptatif et fonds insuffisants

Le champ de message est maintenant un composant de route dédié. Il reste compact à 45 px quand vide, grandit avec le texte jusqu’à 22 % de la hauteur du viewport (160 px au maximum), puis conserve un défilement interne. Il se recalcule au changement de largeur et rétrécit à l’effacement. Entrée envoie, Maj+Entrée ajoute une ligne ; une composition IME ne déclenche pas l’envoi. Le navigateur a mesuré un brief de cinq lignes à 125 px sur 390×568, puis 129 px après passage en 1440×900 et 45 px après effacement. Le chat et le composer restent accessibles sans débordement horizontal ; le clavier logiciel réel n’est pas qualifié par un simple viewport.

La projection Studio ajoute `quote.wallet`, lu depuis `getWalletSummary` du compte autorisé, avec le montant en cents et la devise. La lecture est partagée entre les tours d’une seule réponse, sans cache entre requêtes. Ce solde courant n’est pas ajouté au snapshot immuable du devis ni au contrat MCP. Si la lecture échoue ou la devise/montant n’est pas valide, la projection retourne `null` et la conversation reste visible. Le montant du devis garde son propriétaire de prix existant ; le contrôle serveur de fonds et la transaction de confirmation restent l’autorité.

La carte affiche le solde et n’offre la création qu’avec un devis courant et suffisamment de fonds connus dans sa devise. Un manque de fonds propose le wallet et « Actualiser le solde » ; une lecture indisponible propose l’actualisation. Cette action relit le même devis, sans nouvel appel Sol, préparation ni confirmation. Le refus `INSUFFICIENT_FUNDS` est expliqué en français. Une actualisation explicite avec des fonds suffisants efface ce refus, y compris lorsqu’elle attend une lecture déjà en cours ; les autres erreurs de confirmation ne sont pas effacées par le polling.

Dans le runtime QA, la carte affiche « Solde de test » et distingue le lien du wallet réel. Une recharge du compte réel n’alimente pas le ledger local. Un projet QA séparé a reçu un devis de fixture via le cœur de préparation, avec directeur et disponibilité contrôlés pour ce scénario. Son prix de test est de 5 cents USD, son solde est nul : **ce n’est pas un devis de génération production**, et aucun provider n’a été connecté à ce runtime. Les trois tours existants du projet client ont été préservés. Carte, actualisation et détails ont été contrôlés en Charbon/Olive, desktop et 390×568 / 390×844, avec retour du focus au + après Échap.

Les tests PostgreSQL jetables couvrent préparation à solde nul, refus sans job/débit/provider, recharge locale puis confirmation du même devis, double confirmation idempotente, expiration, isolation compte/projet et panne de lecture wallet. Les tests React couvrent le champ, les états de carte et les actualisations simultanées. La revue indépendante a identifié puis revérifié la perte d’intention d’actualisation pendant une lecture et une ancienne règle CSS limitant le champ à 110 px. Les **576 tests Studio/éditeur passent**, ainsi que TypeScript, lint et contrôle d’exposition ; six avertissements image préexistants demeurent. Aucune nouvelle génération média réelle, migration production ou charge wallet n’a été effectuée. Le raccord provider et la première image récupérée depuis la session native restent le prochain contrôle connecté, distinct de ces simulations.


### English-first evaluation and measured API usage — 1 October 2026

English is the primary language for new conversation scenarios. The reusable fixture is `tests/fixtures/studio-image-english-scenarios.ts`: twenty-one standalone cases plus a ten-turn sequence using actual prior replies. French remains a secondary regression control. Current library labels remain French; English replies must describe the labels actually displayed, not invent translated controls.

`createStudioImageDirector({ onResponse })` observes model, status, returned service tier, raw usage and elapsed time before response validation. Incomplete responses are counted when usage is returned; transport failures without usage remain unknown. The observer excludes prompts, replies, reference URLs and keys. Observer failures do not invalidate a valid draft or induce another API call. The native exported director has no observer by default: this change does not persist account telemetry or expose it in the public API. The QA runner constructs the observer explicitly.

Run the text-only evaluation with a configured `OPENAI_API_KEY` and an absolute report path outside the checkout:

```bash
npm run qa:studio:english:live -- --live --report /absolute/outside-repo/report.json
```

The script loads no env files and never calls the generation service, quote preparation, wallet or media provider. `--only attached-logo,attached-logo-flexible,square-product` selects standalone rechecks; partial conversation selection is rejected. Existing reports are not overwritten at startup. Serialized temporary-file/rename checkpoints preserve a valid report on publish failure, stop starting new calls, and drain responses already in flight. Raw provider errors are not serialized. A report failure, missing usage/cost, wrong action/ratio or missing result makes the run fail.

`studio-sol-cost.ts` is a QA-only public-rate estimator, not billing authority. Rates verified against [OpenAI pricing](https://developers.openai.com/api/docs/pricing) on 1 October 2026: Standard ordinary/cached/cache-write input costs 2/0.10/2.50 USD per million tokens; output costs 10 USD/M. Above 272k input tokens the respective rates are 4/0.20/5/15. Tier multipliers and missing-cache-write ranges are explicit. Ordinary input subtracts cached and write tokens from `input_tokens`; reasoning is already included in `output_tokens`. Unknown model, tier or invalid usage yields no cost estimate. The observed model alias was `gpt-6.1-sol`, tier `default`.

The initial twenty-case salve plus ten-turn conversation returned thirty responses: 22,841 input and 3,830 output tokens, 26,671 total; 6,060 cached and 2,860 cache-write input tokens. Public-rate estimate: 0.073898 USD. All action/ratio checks passed. Separate human reading found natural English and preserved briefs, exclusions and confirmation boundaries, with one overly strong exact-logo-preservation promise. The director now explains generative fidelity limits for logos, text and faces; an exact-preservation requirement pauses for agreement to possible variation. Three focused real rechecks returned 2,894 tokens, estimated 0.008932 USD, and passed exact-required/variation-accepted/ordinary-creation behavior. Total for these English QA calls: 33 responses, 29,565 tokens, estimated 0.082830 USD. No media output fidelity was tested.

Cumulative prefixes of the same measured conversation cost approximately 0.006130 USD for two turns (1,669 tokens), 0.014644 USD for five (5,145), and 0.026522 USD for ten (12,619). These are observed API counters and estimated public-rate costs, not invoices or universal task prices. They exclude media generation, rendering, taxes, regional/contract premiums and Codex agent usage. Eight prior turns are sent to Sol; repeated intent in this case means it does not establish memory of every earlier detail. Production telemetry, durable project-brief memory and quote-state guidance after a help turn remain separate follow-ups.

The OpenAI billing page required human verification and sign-in. Card presence could not be inspected, and no billing state was changed. A working key does not establish a saved payment method. Codex subscription/agent token costs are not exposed by this runner.

The first technical run selected another installed PostgreSQL major version and failed the existing PG17 safety assertions. Re-running with `/opt/homebrew/opt/postgresql@17/bin` first in PATH passed the full Studio suite; no test guard was weakened. Final validation and raw QA reports are stored outside Git.

## Mesure des tokens par projet

Le directeur image transmet une observation serveur attendue avant la validation du résultat : identité de réponse, modèle/tier réellement retournés, compteurs bruts et durée. `image-model-usage.ts` démarre la tentative avec le compte/projet/tour/lease autorisés, puis persiste cette observation dans `studio_image_model_usage`. Une reprise avec draft sauvegardé ne rappelle pas Sol. Les réponses incomplètes consommatrices de tokens restent mesurées ; une erreur de transport ou un checkpoint indisponible conserve un coût inconnu, jamais zéro. Les métriques ne sont pas renvoyées dans la conversation client.

Appliquer explicitement `51_studio_image_model_usage.sql` après 50 avant de déployer ce lecteur. Aucune création de schéma en route. L’insertion initiale doit réussir avant l’appel texte ; une panne ultérieure de métrologie ne répète pas cet appel. Seules la base QA locale et les bases PostgreSQL jetables ont reçu cette migration ; les gates production restent fermés. `tests/studio-image-model-usage-postgres.test.ts` qualifie isolation, reprise, réponses incomplètes, timeout et suppression du projet.

Le prototype indépendant conserve un historique privé `.usage.json` par projet, distinct du journal du tour courant, avec chaque appel de la boucle d’outils et des compteurs de cache nullables. Un ancien journal de reprise ne peut pas effacer une réponse mesurée. `scripts/qa/studio-project-usage-report.ts` agrège les réponses uniques avec l’estimateur QA existant : toute tentative inconnue interdit un total complet. Cela ne remplace ni les devis média, ni la réservation, ni les reçus et remboursements canoniques. Les tarifs publics produisent une estimation API, pas une facture OpenAI.

### Image quote parity and renewal — 2 October 2026

The two MCP reference-image confirmations failed before expiration because transaction pricing omitted the GPT Image 2.5 reference count retained by preparation. The shared pricing owner now includes the same non-mask references for Flare and Sunburst. Immutable request/price validation stays intact. Disposable PostgreSQL tests cover session-owned assets and OAuth HTTPS references, simultaneous confirmation, one submission and one matching charge. This branch fix has not been deployed to the public MCP.

A native expired quote can be renewed with a new request ID and `renewedFromRequestId`. The account/project-scoped source turn must contain the identical message, ordered references and an expired, unconfirmed quote. Its immutable draft and reference fingerprint are reused; references are revalidated before preparing a fresh price. No Sol call, media submission or debit occurs on renewal. Confirmation of the new quote still belongs to the client. The old intent and quote remain unchanged; no extra migration is needed.

The read-only readiness check found the configured application database has neither migrations 49–51 nor the conversation tables. Provider/OpenAI configuration is present. The local QA runtime remains a separate database and wallet. Actual native-wallet qualification therefore awaits explicit migration/runtime preparation; no production schema or wallet was modified by this check.

### Tool-using director and durable brief — 2 October 2026

`STUDIO_CONVERSATION_ACTIONS_ENABLED=true` selects the new native Responses director behind the existing admin/project/session gate. Apply **52_studio_conversation_runs.sql** explicitly after **42** (canonical project revision/connected commands) and 49–51 before enabling it. Migration 52 rejects a missing 42 before creating its tables. It does not change existing projects from legacy to connected. Default-off keeps the image pilot compatible with databases that have only 49–51. No public MCP publication flag changes.

Natural planning and price requests use `pricing_compare` as the primary image/video discovery action. It reads the canonical compatible catalog itself; catalog/detail chains are unnecessary before comparison. A named model can go directly to details, and its selection is preserved. Planning, shot alternatives and cost advice remain reply-only work; preparation requires the client's creation or quote request. The director translates natural duration, framing and sound requirements into explicit settings rather than asking clients for tool keys.

The last allowed Response retains `pricing_compare` as a terminal read. `conversation-current-comparison-reply.ts` presents the returned amounts, actual scenario settings, defaults and baseline differences without purchasing another Response or preparing media. Its video estimates explicitly concern one clip. A failed terminal comparison retains the requested constraints and a pending continuation; it never silently prepares a shorter replacement. Other terminal reads remain unavailable, and earlier checkpointed responses retain their recovery behavior. Frozen task reasoning/output limits are forwarded directly for Luna; Sol retains its adaptive post-catalog reasoning. Non-task Luna uses High reasoning with the existing 2,200-token output bound.

`tests/studio-conversation-terminal-pricing.test.ts` exercises the terminal director path against the canonical comparison service with injected local catalog/pricing dependencies. These tests establish orchestration and presentation, not natural-language model choice. Natural evaluation must use `createStudioConversationDirector` with actual Responses and ordinary briefs, record chosen actions/usage, and deny quote preparation during planning cases; the older image-director English runner does not cover this flow.

The browser-safe `frontend/lib/studio/conversation-action-contract.ts` owns strict actions/results. `conversation-director.ts` uses GPT‑6.1 Sol, medium reasoning, sequential tools and at most four Responses calls per turn. The model can read the owned project and certified executable image catalog, update its durable brief with a memory revision, prepare one image quote, or recover a generation by its owned quote. No confirmation, shell, arbitrary URL or identity tool is supplied. Successful quote preparation ends the turn; advice remains a normal reply. Video/audio/editing remain unavailable until their adapters are wired.

`conversation-actions.ts` calls canonical generation owners. `conversation-image-run.ts` adapts the existing image turn to those actions: it checkpoints the chosen draft before preparation and commits the quote backlink and action result in the quote transaction. A failed preparation resumes the saved intent with a new action receipt, without another Sol call. Memory writes and receipts also commit together. `conversation-run-repository.ts` stores per-project brief/decisions, immutable action inputs/results and each Responses request/output. Completed usable responses resume without another model call; explicit retries of incomplete or invalid responses retain the earlier usage. Unknown transport/checkpoint costs stay unknown.

The durable brief is supplied in addition to the last eight conversational turns. It is descriptive model memory, never pricing, consent or montage authority. The observed canonical project revision is recorded per action; future editing must still use the existing optimistic revision checks. Account/project predicates, turn leases and cascading project deletion scope all journal readers. Private response output is stored for tool-loop recovery; usage readers expose only whitelisted counters, response/model/tier and timings, not prompts or tool arguments. `listStudioConversationUsage` returns each tool-loop call in the same usage shape as the image pilot for QA aggregation; it does not bill tokens to the wallet.

Disposable PostgreSQL qualification covers a vague newcomer sequence, durable constraints, exact quote, lost ACK after job acceptance, one provider invocation/charge, interruption before an action result, incomplete/unknown model usage, failed preparation recovery, memory conflicts and foreign-account/project refusal. These controlled provider/model outputs establish the native contracts; they are not a completed real film.

The existing live QA chat subsequently ran the new director on the natural question “Do you still remember what we're making? I'm a bit lost.” Sol recovered the prior creative direction, wrote a durable brief and four decisions, and answered without a quote or media job. Three Responses calls returned 4,065 tokens, estimated 0.0079371 USD by the existing QA public-rate estimator. All usage was known. Reload preserved the answer. The first attempt stopped before a model call because the QA schema lacked migration 42; only the owned socket-only QA database was migrated, preserving the conversation. Production remains unchanged.

### Native video and Audio service adapters — 2 October 2026

Apply **53_studio_media_generation_scope.sql** explicitly after 49 before using these adapters. It extends the immutable session/project quote scope to image/video/audio, retaining wallet-only funding and a null OAuth client. Existing OAuth origin and project bindings remain unchanged. After media-session quotes exist, rollback is by gates; do not restore the image-only constraint over those rows.

`createStudioVideoGenerationService` shares the image adapter's private visual service, canonical prepare/confirm owners and owned image resolution. Its catalog exposes only certified text-to-video/image-to-video tuples; its codec reads/mutates only video quotes. Session core accepts one output with owned assets for those two workflows and the two image workflows; broader video modes/HTTPS references remain rejected. Controlled Wan 3 5 s/480p/no-audio tests cover creation and animation, exact receipt, concurrent confirmation and recovery, plus OAuth, image-surface and foreign-project refusal.

`createStudioAudioGenerationService` reuses canonical Audio packs, provider availability, pricing snapshots, reservation, status and exact refund. Its V1 catalog is certified voice/music. `createPrepareAudioGenerationForActorService` and `createConfirmAudioGenerationForActorService` accept a server-constructed session actor; the original public Audio adapters still require OAuth with a non-null client. The shared core verifies quote origin before reservation or replay. Owned Audio references use the same identity/original-media facts; the Studio adapter additionally checks the project and existing Studio media resolver. No alternate wallet or provider implementation is added.

The focused media/core suite passed 59 controls, including the existing Audio OAuth and reservation tests and session English voice/instrumental music fixtures. The subsequent native wiring is described below. No public MCP Audio flag, production migration, media spend or provider retry changed.

### Native media conversation wiring — 2 October 2026

The default-off **STUDIO_CONVERSATION_MEDIA_ENABLED** gate is effective only with the existing conversation/action gates and admin access. Migration 53 and the coordinated origin-aware quote readers must be installed before activation. Without the gate, the model receives only image tools and cannot execute a media tool even if it invents its name. Existing image drafts and request identities remain compatible.

`conversation-media-contract.ts` supplies strict video, voice and music intents. A saved turn has either its legacy image direction or an explicit media intent, never both. The director writes the motion prompt, narration or music prompt; server adapters select the certified economic Wan 3 5 s/480p/silent, available Seed voice, or available Lyria clip 30 s variant. The model cannot confirm payment. One creation ends a turn with its canonical exact quote. Availability is read from the actual catalog; unavailable providers produce a useful failure, not simulated media.

`conversation-image-run.ts` checkpoints the immutable media direction before preparation and commits its quote backlink/action receipt in the same transaction. The native conversation service selects the image/video/Audio reader and confirmation owner from that saved intent, retaining account/project scopes. Failed preparation, quote renewal and lost confirmation replies reuse the same saved direction or accepted job without calling Sol or submitting a replacement. Audio job IDs remain distinct from quote IDs.

`conversation-media-generation.ts` reads only ready outputs of completed, visible, accepted session jobs in the owned project. Animation sources are explicitly attached library images or those exact project image outputs; guessed IDs and outputs from another project never reach the library write owner. Explicit animation reuses `saveJobOutputToLibrary` for an idempotent reusable image identity, then the existing Studio media resolver and canonical first-frame reference validation. It does not promote media on a read route. The director receives quote/job identities and actual statuses as project facts, not private output URLs.

The + picker exposes image/video/audio filters, recent creations and the existing import endpoints only under the media gate. At most eight distinct owned references may be attached. Only image attachments become Responses image inputs; video/audio attachments contribute identity and measured metadata, with no claim of audiovisual analysis or transcription. The existing session/project-scoped pending request survives reload with those identities.

Quote presentation derives format, duration, silence, script and music settings from the canonical request. Inline video/audio players use original URLs, explicit controls and `preload="none"`; they do not autoplay. App locale chooses English or French UI. Controlled native PostgreSQL tests cover all three media intents, no preparation charge, double confirmation, foreign-project refusal, reopened outputs, failed preparation and script-preserving renewal. The Studio QA suite passed **612 tests**, typecheck and lint (six existing image-element warnings). These are local contract/fixture proofs; real provider qualification and the 25 s film remain pending. Timeline/editing/export tools are not exposed by this gate yet.

### Canonical conversation editing — 2 October 2026

The separate default-off `STUDIO_CONVERSATION_EDITING_ENABLED` gate requires the existing conversation/action/admin/session gates and migration 42. It creates no schema on requests. `createStudioConversationProject` creates a fresh connected Project and one empty canonical Sequence with an idempotent receipt. Existing legacy projects remain untouched; their conversation offers an explicit new film rather than silently converting their canvas.

`conversation-timeline-editing.ts` is a strict frame-command adapter over the existing timeline helpers, not another timeline model. Insert, ripple trim, move/reorder, gain (canonical percentage) and remove use `conversation-edit-command.ts`, the same owner for authenticated manual gestures and Sol tools. The command locks the owned aggregate, checks its expected revision, preserves every other sequence/graph/bin field and immutable montage provenance through `saveStudioWorkspace`, then commits its receipt. A duplicate command replays; a stale revision refuses to overwrite. Source duration and dimensions come from measured media facts, never requested generation settings. Bot insertion accepts attached library refs, existing project assets or exact ready outputs of completed session jobs in this Project.

The director receives `timeline_read` and `timeline_edit` only behind the gate. It supplies exact sequence/revision/clip identities; the server supplies the scope and idempotency key. The run's completed action and canonical mutation share the same real transaction. A lost final chat reply replays the action checkpoint without cutting twice; conflict feedback asks Sol to read the changed timeline and preserve the manual edit. Result frames describe the actual clamped edit, not merely its requested length.

The native footer reuses canonical timeline playback and program layers. Opening a clip/Play mounts a small monitor above the timeline, and Collapse pauses and unmounts it. There are no duplicate playback controls in the monitor. Source-time calculation is shared with trim verification; signed original-media access is ephemeral and never written back into canonical state. Manual handles preview using the same helper before submitting the frame command. The private byte-backed browser proof covers source-in trim, ripple, seek/play, collapse, reload, charcoal/olive and mobile composer hierarchy. Inserting measured visual media uses the same fit scale as the montage builder. The director limits its fourth Response to a final reply or a terminal prepare action; editing and payment tools are excluded from that slot, and an invented editing call cannot mutate state.

## Native export adaptation — 2 October 2026

`STUDIO_CONVERSATION_EXPORTS_ENABLED` is separately default-off and requires conversation/editing/action access. The compact export dialog reuses `useExportController`, the canonical render manifest, estimate, reservation and worker. It starts on Draft and shows the exact current estimate before explicit confirmation. The control is absent when the canonical worker launcher is unconfigured; the model has no export/payment tool. Original source dimensions remain distinct from the sequence/export dimensions.

The project-scoped `conversation-exports` GET recovers canonical jobs across this owned Project's live sequences. It is SELECT-only, does not create a missing export schema and returns only account-owned statuses/artifacts. Completed results use explicit inline original-video controls in the chat; reopening does not depend on a local controller cache. PostgreSQL recovery tests cover foreign accounts/projects, deleted projects, active/completed jobs and a missing table.

The renderer now bundles a dedicated `registerRoot` entry point. `OffthreadVideo` extracts precise source frames for server rendering, with PNG intermediates and explicit BT.709 output to avoid the browser-video/JPEG color drift found by the local proof. No manifest or audio-provenance owner is replaced. The opt-in real-render test checks a 3 s, 1280×720, 90-frame MP4 against exact decoded source frames and both adjacent-frame negative controls, plus the distinct audible embedded tones. H.264 is lossy: saturated synthetic RGB comparisons are calibrated with a .93 floor and a .04 margin over adjacent source frames, not a lossless-image claim.

This is local editing/render qualification using synthetic owned fixtures. Real generated-media insertion, remote worker upload/recovery, native provider/wallet qualification and the natural 25 s film remain open. Follow `studio-conversation-pilot-readiness.md` before a pilot or replacement of the existing Studio.

The authorized isolated cloud preparation is recorded in `studio-conversation-pilot-environment.md`. Native localhost Auth may keep its public app/site origin while server-only `FAL_WEBHOOK_BASE_URL` selects the protected HTTPS callback deployment. A project-specific `FAL_WEBHOOK_VERCEL_BYPASS_SECRET` requires a separate `FAL_WEBHOOK_TOKEN`; bypassing deployment protection never replaces application callback authentication. Both are excluded from public variables and source archives. The bounded director's fourth Response may now prepare a terminal quote or reply, but cannot continue nonterminal tool loops or confirm payment.
