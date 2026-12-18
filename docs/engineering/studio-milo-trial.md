# Studio conversationnel et montage avec Milo

## Périmètre

La conversation reste l’entrée par défaut. Les idées remplissent un brouillon.
Un montage enregistré se retrouve dans le fil. Son raccourci apparaît au-dessus
du message quand la vignette précédente n’est plus visible. Le lecteur et les
pistes restent facultatifs. Les médias se joignent depuis le message.

Le lanceur privé du Mac, son compte fictif, son stockage, ses secrets et son
compteur sont hors de cette branche. Les pages marketing restent séparées.
Les essais du navigateur emploient des réponses programmées et des données
jetables. Ils vérifient les gestes et la persistance. Ils ne mesurent pas la
qualité du modèle ni un coût réel.

## Ouverture générale et retour à la vue précédente

- Le serveur vérifie l’accès habituel au projet. La page et les services
  de traitement prennent l’identité du membre authentifié. La requête du
  navigateur ne choisit ni la version ni le compte.
- En production, en prévisualisation Git et sur un worker autonome en mode
  production, la nouvelle vue est active par défaut pour chaque membre de
  Studio authentifié. Aucun changement de modèle, d’allocation de crédits
  ou de la [politique d’assistance](milo-astra-launch.md) n’en découle.
- Pour revenir à la vue précédente, appliquer `STUDIO_MILO_TRIAL=false`
  au site et au worker puis redéployer par la procédure Git habituelle. Recharger
  l’interface. Les corrections déjà acceptées gardent leur cible et leurs
  contrôles de révision. Le serveur refuse toute nouvelle sélection avant
  réservation. Les messages ordinaires restent disponibles. Aucun projet
  ni devis n’est supprimé.
- En cas de besoin, `STUDIO_MILO_ROLLOUT_IDS` restreint la nouvelle vue aux
  seuls UUID indiqués, séparés par des virgules. Une chaîne vide, un joker ou
  une entrée mal formée ferment la nouvelle vue. **Retirer cette variable
  rétablit l’accès général** si le commutateur le permet. La désactivation
  explicite est prioritaire. En développement local et en test, définir
  `STUDIO_MILO_TRIAL=true` pour activer la nouvelle vue.
- Le correctif des durées composées, le vocabulaire des modes et la stabilité
  du bouton de création sont communs aux deux vues.

## Vérifications de livraison

1. Confirmer le dernier `main`, la source déployée et les contrôles requis
   selon [la procédure GitHub et Vercel](../deployment/github-vercel.md).
2. Sur deux comptes de test indépendants, vérifier l’accueil, les modes, l’aide,
   la restauration d’un projet existant et l’absence de débit au simple clic
   sur une idée. Aucun outil ni crédit supplémentaire ne doit être accordé.
3. Depuis le message, joindre une vidéo, une voix et une musique autorisées.
   Les placer explicitement. Choisir la musique puis demander une baisse de
   volume. Vérifier la révision, les autres pistes, le rechargement et
   l’annulation disponible. Réessayer depuis une autre version du montage.
4. Demander le prix d’une vidéo de 3 min 30. Vérifier que les plans totalisent
   210 secondes et distinguer l’estimation globale du premier devis. Ne
   déclencher aucun achat pour ce contrôle.
5. Sur un média privé de test, mettre en pause puis joindre une image.
   Vérifier que le brouillon, le plan et la position restent en place et
   qu’aucun message ne part. Essayer aussi une source lisible qui refuse
   la capture. Le test local simule les deux politiques. Seule une lecture
   autorisée depuis le domaine réel permet de qualifier le stockage distant.
6. Après livraison, confirmer la révision du site et de l’API. Vérifier les
   erreurs des routes Studio et du traitement des tâches. Dans
   [Assistants](assistant-review.md) (`/admin/assistants`), distinguer les
   comptes internes des clients, les échecs des usages en attente et les
   coûts connus des appels sans tarif. Contrôler séparément les éventuelles
   doubles réservations. Comparer les volumes à fenêtre égale, sans exporter
   messages ou médias. Revenir à la vue précédente en cas d’écart de droits,
   de facturation ou d’intégrité d’un montage.

## Garanties du montage

- Les droits d’accès, les options du compte, les outils de recherche, les
  autorisations de montage, les plafonds et la facturation existants restent
  applicables. Une prévisualisation connectée requiert une configuration
  isolée et des services compatibles, y compris le worker des tâches.
  Sur celle-ci, des réponses et des recherches peuvent consommer des crédits.
  Les générations conservent leur devis et leur confirmation explicite.
- L’interface transmet dans `timelineFocus` l’identité et la position d’un
  seul élément de la séquence. Le serveur compare le projet, la séquence,
  la révision, le type et le repère avec `timeline.read` avant tout
  `timeline.edit` ciblé. Après une écriture, Milo doit relire la séquence.
  Une autre version impose de resélectionner le plan. Les contrôles existants
  de propriété, de verrouillage et d’idempotence restent actifs.
- « Modifier ce plan » sélectionne un élément sans en envoyer les pixels.
  « Joindre l’image » prépare une référence JPEG à partir du plan visible
  sur demande explicite. Pendant un fondu ou une superposition, le bouton
  disparaît pour éviter de joindre un autre plan. Le lecteur tente
  un accès anonyme CORS à la source déjà autorisée. En cas de refus, il
  réessaie en lecture ordinaire. Une image illisible ne déclenche aucun
  envoi du fichier d’origine ni de son URL signée. On peut toujours sélectionner
  le plan ou joindre une photo depuis le message. L’import réussi place le
  JPEG parmi les références. L’envoi à Milo reste une action distincte.
- Une réponse `savedEdit` marque uniquement la révision et le plan ou le son
  réellement enregistrés par le serveur. Elle permet de revoir une correction
  demandée en langage naturel, même sans sélection. Elle ne sert jamais de
  cible de commande. Recharger une conversation ou lire un conseil ne force
  pas l’ouverture du lecteur.
- Une correction de durée, de position ou de gain peut donner lieu à un reçu
  `clipChange`. L’annulation est proposée si la commande inverse rétablit
  exactement les positions, durées, décalages source, niveaux, silences et
  références de sous-titres de toutes les pistes, vérifiés par SHA-256.
  Une correction manuelle offre un niveau d’annulation dans la session.
  Le dernier reçu compatible de Milo reste vérifiable après une réponse
  de texte et un rechargement du projet, tant que la révision reste identique.
  Une suppression, un remplacement ou un achat ne bénéficie pas de ce raccourci.
- Le stockage de projet reste celui de Studio. Aucun nouveau schéma SQL,
  endpoint de production ou outil MCP n’est ajouté. Le délai et le prix d’un
  film long dépendent des modèles disponibles et des devis effectifs.

## Vérification

```sh
npm run qa:editor
npm run test:editor:e2e
STUDIO_BROWSER_ENGINE=chromium frontend/node_modules/.bin/tsx \
  --tsconfig frontend/tsconfig.json --test tests/connected-studio-milo-trial-browser-integration.test.ts
```

Le test navigateur utilise uniquement ses propres identifiants fictifs. Il
accepte aussi `webkit` et `firefox` en environnement de test et un dossier facultatif
`STUDIO_PROOF_DIRECTORY` pour enregistrer les vues du parcours.
