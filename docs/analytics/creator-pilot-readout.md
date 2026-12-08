# Mesure du pilote Créateurs

Le lien personnel redirige avec la campagne `creator-pilot`. Le parcours Analytics existant conserve `first_touch_source`, `first_touch_medium`, `first_touch_campaign` et `first_touch_content` si la personne autorise la mesure. Le checkout transmet ces champs au reçu Stripe canonique. Le code de parrainage contenu dans `first_touch_content` doit correspondre à un membre du pilote.

## Lecture sur une période fermée

[creator-pilot-readout.sql](./creator-pilot-readout.sql) est une requête de lecture seule. Elle prend deux dates UTC, avec début inclus et fin exclue, et la liste courante des comptes à exclure des mesures commerciales. Le test du programme l’exécute sur PostgreSQL jetable avec des reçus synthétiques. Le résultat ne contient ni identifiant de client ni lien individuel.

- Les clics sont les redirections comptabilisées par MaxVideoAI. Un même visiteur peut en générer plusieurs.
- Les premiers payeurs observés sont des comptes distincts avec une recharge Stripe confirmée, consentie et attribuée à un premier contact du pilote. Le reçu doit porter le marqueur de premier paiement externe enregistré. La couverture actuelle concerne le paiement par recharge. L'auto-parrainage, les comptes exclus, les reçus de test et les recharges sans attribution sortent du décompte.
- La mesure des inscriptions utilise l’événement `sign_up_completed` et les mêmes champs de premier contact. Pour une première lecture GA4, contrôler que ces dimensions remontent, puis dédupliquer au niveau de la propriété disponible avec consentement. En l’absence d’export, laisser le compteur d’inscriptions non mesuré.
- Les dépôts, décisions manuelles et recharges sont des observations de période. Pour un taux de conversion, constituer une cohorte de premiers contacts consentis avec une durée de suivi identique. Un ratio entre les lignes de cette requête mélange des populations.
- Les crédits émis, alloués à des générations et restaurés par remboursement sont affichés en centimes de crédits. Le coût fournisseur doit provenir des usages rapprochés. Échantillonner le temps de vérification par réseau, y compris les dossiers où les preuves manquent, avant d’extrapoler les minutes par publication.

Le simulateur de barème permet de renseigner la consommation probable, le coût fournisseur pour 100 $ de crédits utilisés et les minutes de contrôle. Conserver ces hypothèses avec les résultats de la cohorte pour les comparer aux observations.
