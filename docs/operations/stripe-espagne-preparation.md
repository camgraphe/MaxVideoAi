# Bascule des recharges Stripe entre deux comptes

Le compte français (FR) reste le compte par défaut. Une prévisualisation, le
passage à une nouvelle année ou l’activation d’un moyen de paiement dans Stripe
ne déplace aucune vente. La livraison du code, la configuration et le feu vert
commercial sont trois décisions séparées.

## Périmètre

- Les recharges hébergées et Express utilisent `POST /api/wallet`. Le serveur
  choisit le compte. Express conserve la clé publique associée à sa session.
- Le portefeuille applicatif et l’historique restent communs. Les deux comptes
  Stripe ont chacun leurs clients, leurs justificatifs et leurs notifications.
  Les anciennes lignes sans indication de vendeur restent attribuées à FR.
- Les liens MCP et Desktop qui ouvrent `/billing` suivent ce parcours.
  Vérifier séparément les liens Stripe autonomes, abonnements, boutiques
  mobiles et autres canaux éventuels. Le contrôle ne les suspend pas.
- Les nouveaux paiements directs historiques sont indisponibles pendant la
  pause et sous routage ES. Les paiements déjà engagés restent à rapprocher
  sur leur compte d’origine.

## Préparer et vérifier

1. Vérifier la révision Git, Quality CI et la prévisualisation exacte selon le
   [guide de livraison](../deployment/github-vercel.md). Utiliser exclusivement
   des données fictives pour les essais de paiement et une base isolée.
2. Pour une livraison autorisée, appliquer la migration additive
   `118_stripe_wallet_sales_control.sql` avant d’activer le contrôle.
   Elle ajoute les deux tables de routage et de clients. Sur une installation
   neuve, la ligne de contrôle est neutre. Réappliquer la migration conserve
   l’état existant. Vérifier la ligne dans l’environnement visé.
3. Vérifier les [variables requises](../engineering/environment-reference.md)
   par environnement, l’identité et le pays de chaque compte, la séparation
   des clés et des secrets et le mode de chaque intégration. Pour les essais
   Stripe, vérifier `livemode=false` avant toute transaction.
4. Qualifier les deux destinations et les huit types d’événements du
   [contrat webhook](../engineering/stripe-webhook.md). Le chemin historique
   `/api/stripe/webhook` reste FR et `/api/stripe/webhook/es` reçoit ES.
   Un secret de destination appartient à une seule destination et un seul mode.
   Vérifier les signatures, les refus croisés, les reprises et les doublons.
5. Contrôler les capacités de paiement, les versements, les cartes, les
   restrictions, les domaines utilisés par Elements et les moyens proposés sur
   navigateur compatible. Tester Apple Pay et Google Pay sur appareil éligible.
   L’état du Dashboard seul ne démontre pas une transaction de bout en bout.
6. Valider séparément l’identité affichée, les conditions, le traitement des
   taxes et les factures et avoirs. Conserver les pièces administratives et les
   identifiants opérationnels dans leur dossier restreint.

## Comportement du contrôle

Quand `STRIPE_WALLET_SALES_CONTROL_ENABLED=true`, le serveur lit la ligne
de contrôle sous verrou avant la création ou la réutilisation d’une session.
Lire les valeurs avant toute intervention autorisée et en contrôler le résultat.

```sql
SELECT cutover_at, es_approved, paused
FROM public.stripe_wallet_sales_control WHERE singleton;
```

| État | Nouvelles recharges |
| --- | --- |
| Pause explicite ou ligne indisponible | Suspendues |
| Heure de bascule absente, hors pause | FR |
| Plus de 35 minutes avant l’heure convenue, hors pause | FR |
| Dans les 35 dernières minutes avant la bascule | Suspendues |
| Heure atteinte sans accord ES ou contrôle ES en échec | Suspendues |
| Heure atteinte, accord ES et vérifications réussies, hors pause | ES |

Le délai de 35 minutes laisse expirer les sessions prévues pour 31 minutes.
Une session émise peut encore être payée. Une banque peut confirmer plus tard.
Inventorier les sessions ouvertes et les paiements en traitement. Toute
expiration manuelle exige de vérifier le compte et l’état réel du paiement.

Une session encore payable, en traitement ou payée sans crédit rapproché
retient un nouvel achat du même montant par le même utilisateur sur l’autre
compte (HTTP 409). Les confirmations tardives, documents, remboursements et
litiges restent liés au compte d’origine. Un événement de remboursement ne
retire pas de crédits du portefeuille.

## Repli

Si un prérequis manque, laisser l’accord ES désactivé et maintenir la pause
à l’heure convenue. En cas d’incident après ouverture, demander la pause
explicite du contrôle en service. Garder les deux webhooks actifs, rapprocher
les sessions, les crédits et les factures, puis obtenir un nouveau feu vert.
Désactiver le drapeau de contrôle rétablirait le comportement FR par défaut.
Une reprise FR nécessite une décision explicite. Si le contrôle est absent
ou non livré, organiser séparément un arrêt autorisé des nouvelles ventes,
y compris pour chaque lien autonome.

## Preuves de la recette Stripe du 26 décembre

La recette antérieure dans deux sandboxes utilisait un utilisateur fictif,
PostgreSQL 17 jetable et deux relais Stripe CLI. Les quatre achats de test
(hébergé en EUR et Elements en USD sur chaque compte) ont donné quatre PDF
et quatre crédits uniques pour un total de 185 USD avec taux de change
de test égal à un. Les 16 notifications ont été reçues. Les rejeux ont
été reconnus et les signatures croisées refusées. La recette a aussi couvert
un refus carte, un défi 3-D Secure, une confirmation FR après un achat ES,
un remboursement total FR et un remboursement partiel ES avec avoir.

Ces résultats concernent les sandboxes et la version alors testée. Les cas
de paiement bancaire différé sont également simulés dans les tests PostgreSQL.
Une nouvelle révision demande sa propre validation. Vérifier ensuite les
premiers paiements réels autorisés sur les deux comptes en rapprochant chacun
avec son crédit et sa pièce.

## Rejouer les tests locaux

Depuis la racine du dépôt, ces tests utilisent PostgreSQL 17 jetable, des
notifications signées localement et un double de Stripe.

```sh
env -i "PATH=$PATH" TMPDIR=/tmp LC_ALL=C LANG=C node scripts/run-postgres-tests.mjs \
  pnpm exec tsx --tsconfig frontend/tsconfig.json --test --test-concurrency=1 \
  tests/stripe-wallet-cutover-postgres.test.ts tests/stripe-merchant-webhook-postgres.test.ts \
  tests/stripe-wallet-transition.test.ts tests/stripe-wallet-sales.test.ts \
  tests/billing-read-routes-postgres.test.ts tests/billing-post-checkout-browser.test.ts \
  tests/wallet-captcha-handoff-browser.test.ts
```

[Contrat Checkout](../engineering/billing-checkout.md) ·
[Tests Stripe](https://docs.stripe.com/testing/overview) ·
[Domaines de paiement](https://docs.stripe.com/payments/payment-methods/pmd-registration)
