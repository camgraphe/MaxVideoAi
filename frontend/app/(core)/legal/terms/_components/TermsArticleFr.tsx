import { WithdrawalForm } from './WithdrawalForm';
import Link from 'next/link';
import { readPublicLegalProvider } from '@/server/public-legal-provider';

export function TermsArticleFr({
  subprocessorsHref,
}: {
  version: string;
  effective: string | null;
  subprocessorsHref: string;
}) {
  const { email } = readPublicLegalProvider();
  return (
    <article className="stack-gap-lg text-base leading-relaxed text-text-secondary">
      <p>
        Ces conditions régissent votre compte MaxVideoAI, vos achats de crédits et l’utilisation des outils de création. La politique de confidentialité explique le traitement de vos données. Vous choisissez séparément si vous acceptez les cookies facultatifs.
      </p>

      <section className="stack-gap-sm">
        <h3 className="text-lg font-semibold text-text-primary">1. Éligibilité &amp; âge</h3>
        <p>
          Vous devez avoir au minimum <strong>18 ans</strong> (ou l’âge de la majorité dans votre pays, si plus élevé) pour utiliser le Service. Si vous agissez
          au nom d’une entreprise ou organisation, vous garantissez avoir le pouvoir de l’engager juridiquement.
        </p>
      </section>

      <section className="stack-gap-sm">
        <h3 className="text-lg font-semibold text-text-primary">2. Votre compte</h3>
        <p>
          Gardez vos identifiants confidentiels et ne les partagez pas. Vous êtes responsable de toute activité réalisée via votre compte. Nous pouvons
          suspendre ou résilier un compte qui enfreint ces Conditions, détourne le Service ou viole la loi.
        </p>
      </section>

      <section id="wallet-credits" className="stack-gap-sm scroll-mt-[calc(var(--header-height)+24px)]">
        <h3 className="text-lg font-semibold text-text-primary">3. Prix, paiements et crédits</h3>
        <p>Une recharge vous donne des crédits à utiliser sur MaxVideoAI. Le solde du portefeuille est exprimé en dollars américains. Avant de payer, vérifiez les crédits que vous recevrez, la devise du paiement, les taxes, les remises éventuelles et le total. Stripe traite le paiement.</p>
        <p>Avant de lancer une génération, vérifiez le prix correspondant aux réglages choisis. Si un incident technique empêche la livraison, consultez votre solde et signalez tout crédit manquant. Un recrédit ne rembourse pas le paiement initial.</p>
        <p>Pour demander un remboursement ou poser une question sur des crédits achetés et non utilisés, écrivez à l’adresse ci-dessus. Indiquez le courriel du compte et, si possible, la référence du reçu ou de la génération. Les crédits offerts n’ont pas de valeur de remboursement. Vos droits légaux restent applicables.</p>
        <p>Pour un achat antérieur, reportez-vous au vendeur et à la date figurant sur le reçu ou la facture. Ces conditions ne modifient pas les opérations antérieures.</p>
        <p><Link href="/return-policy#refund-review" className="font-medium underline">Politique et procédure de remboursement (anglais)</Link></p>
      </section>

      <section className="stack-gap-sm">
        <h3 className="text-lg font-semibold text-text-primary">4. Devise du paiement</h3>
        <p>Vous pouvez payer en dollars américains ou en euros selon les options proposées. Le reçu indique la devise du paiement. Votre banque peut appliquer des frais de change.</p>
      </section>

      <section className="stack-gap-sm">
        <h3 className="text-lg font-semibold text-text-primary">5. Sorties assistées par IA</h3>
        <ul className="ml-5 list-disc space-y-2">
          <li>Vous êtes responsable des prompts, des contenus fournis et de l’usage des sorties. N’envoyez aucun contenu illégal, contrefaisant ou nocif.</li>
          <li>Les rendus sont probabilistes, peuvent contenir des artefacts ou être inexacts. Vérifiez-les avant toute utilisation.</li>
          <li>Ne diffusez pas de sorties qui violeraient des droits (vie privée, image, propriété intellectuelle) ou des lois. Mentionnez clairement tout média synthétique lorsque c’est requis.</li>
        </ul>
      </section>

      <section id="generated-media-rights" className="stack-gap-sm scroll-mt-[calc(var(--header-height)+24px)]">
        <h3 className="text-lg font-semibold text-text-primary">6. Contenus utilisateur &amp; médias générés</h3>
        <p>
          Vous conservez les droits que vous détenez sur les contenus fournis au Service. Les tiers conservent leurs propres droits. Nous pouvons stocker, traiter et afficher ces assets uniquement pour livrer le rendu demandé (texte-vers-vidéo ou image-vers-vidéo), router les jobs, fournir les fonctionnalités activées dans votre workspace et respecter nos obligations de sécurité. Nous ne revendiquons aucune propriété sur les uploads.
        </p>
        <div id="reference-rights" className="stack-gap-sm scroll-mt-[calc(var(--header-height)+24px)]">
          <h4 className="font-semibold text-text-primary">Visage ou voix d’une personne réelle.</h4>
          <p>Avant d’utiliser une photo, une vidéo ou un enregistrement comme référence, vous garantissez que vous avez les droits sur le fichier et, pour chaque personne identifiable, son accord explicite ou une autre autorisation valable pour l’usage prévu. Un représentant légal ou habilité peut donner cet accord lorsque la loi le permet.</p>
          <p>L’autorisation doit couvrir l’utilisation de l’apparence ou de la voix pour la création demandée, ainsi que la transmission de la référence et le traitement des données du visage ou de la voix par MaxVideoAI et les prestataires qui réalisent cette création. Cela vaut aussi pour les fichiers provenant d’Internet, des réseaux sociaux ou d’une caméra de surveillance.</p>
          <p>Vous devez pouvoir justifier cette autorisation sur demande raisonnable. Si elle expire ou est retirée, cessez les nouvelles utilisations qui en dépendent. Toute diffusion du résultat doit respecter les usages autorisés. MaxVideoAI peut refuser une référence ou suspendre sa réutilisation en cas de contestation.</p>
        </div>
        <ul className="ml-5 list-disc space-y-2">
          <li>
            <strong>Utilisation commerciale.</strong> Les utilisateurs peuvent utiliser commercialement leurs générations, sous réserve des droits de
            tiers, des lois applicables et des éventuelles restrictions propres au modèle ou fournisseur utilisé.
          </li>
          <li>
            <strong>Licence sur les médias générés.</strong> Pour chaque sortie produite via MaxVideoAI, vous nous accordez une licence mondiale, non exclusive, gratuite, transférable et sous-licenciable pour héberger, reproduire, indexer, afficher et utiliser ces vidéos afin (a) d’exploiter le Service, (b) d’améliorer le routage, les protections et les modèles, (c) de mener des enquêtes sécurité/abus et (d) de présenter la galerie Examples, les pages modèles, études de cas ou supports marketing.
            {' '}La publication par MaxVideoAI d’un résultat où une personne réelle est identifiable, notamment en galerie ou en publicité, exige des droits couvrant cet usage.
          </li>
          <li>
            <strong>Publication et retrait.</strong> Les nouveaux rendus sont privés par défaut et ne figurent pas dans les galeries publiques. MaxVideoAI peut en publier une sélection après revue, selon la licence ci-dessus. Pour demander un retrait, une désindexation ou un effacement, écrivez à{' '}
            <a className="font-medium underline" href={`mailto:${email}`}>{email}</a>{' '}
            ; nous honorerons votre demande sauf obligation légale contraire. Un lien de fichier partagé peut donner accès au média. Le retrait d’une page publique n’efface pas à lui seul les fichiers stockés ni les copies déjà téléchargées par des tiers.
          </li>
          <li>
            <strong>Uploads vs. médias générés.</strong> Les logos, images ou vidéos importés restent la propriété de leurs titulaires respectifs. Nous les utilisons pour produire le rendu demandé ou en diagnostiquer la qualité, dans les conditions prévues ci-dessus. Les rendus vous appartiennent sous réserve de la licence ci-dessus et vous êtes responsable des droits de tiers incorporés.
          </li>
          <li>
            <strong>Notre propriété intellectuelle.</strong> MaxVideoAI conserve la propriété de la plateforme, des interfaces, des pipelines, des améliorations techniques et des systèmes de sécurité. Aucune cession d’IP n’est accordée au-delà des droits limités prévus ici.
          </li>
        </ul>
      </section>

      <section className="stack-gap-sm">
        <h3 className="text-lg font-semibold text-text-primary">7. Propriété du Service</h3>
        <p>
          Nous (ainsi que nos concédants) détenons le Service, y compris les logiciels, modèles, outils de sécurité, interfaces, documentations et marques. Hormis les droits expressément accordés, aucune propriété intellectuelle ne vous est transférée.
        </p>
      </section>

      <section className="stack-gap-sm">
        <h3 className="text-lg font-semibold text-text-primary">8. Utilisation acceptable</h3>
        <ul className="ml-5 list-disc space-y-2">
          <li>Interdiction de rétro-ingénierie, d’accès non autorisé ou de perturbation du Service.</li>
          <li>Interdiction de contenu illégal, diffamatoire, haineux ou contrefaisant.</li>
          <li>Interdiction d’utiliser les sorties pour l’identification biométrique, la surveillance ou des pratiques trompeuses sans autorisations ni mentions requises.</li>
        </ul>
      </section>

      <section className="stack-gap-sm">
        <h3 className="text-lg font-semibold text-text-primary">9. Services tiers</h3>
        <p>
          Nous nous appuyons sur des sous-traitants de confiance (Stripe pour les paiements, hébergeurs/CDN, stockage objet, bases de données, partenaires d’inférence IA). Consultez la Politique de confidentialité et la{' '}
          <Link href={subprocessorsHref} className="text-brand underline hover:text-brandHover">
            liste détaillée des sous-traitants
          </Link>
          .
        </p>
      </section>

      <section className="stack-gap-sm">
        <h3 className="text-lg font-semibold text-text-primary">10. Disponibilité &amp; évolutions</h3>
        <p>
          Nous visons une haute disponibilité mais ne pouvons garantir l’absence d’interruptions. Les fonctionnalités peuvent évoluer ou être retirées avec un préavis raisonnable lorsque c’est possible.
        </p>
      </section>

      <section className="stack-gap-sm">
        <h3 className="text-lg font-semibold text-text-primary">11. Garanties &amp; exclusions</h3>
        <p>
          Le Service est fourni « en l’état » sans garantie de qualité marchande, d’adéquation à un usage particulier ou d’absence de contrefaçon. Les sorties sont générées par des systèmes probabilistes et peuvent être inexactes. Vous les utilisez à vos risques.
        </p>
      </section>

      <section className="stack-gap-sm">
        <h3 className="text-lg font-semibold text-text-primary">12. Limitation de responsabilité</h3>
        <p>
          Dans la limite permise par la loi, notre responsabilité cumulée est plafonnée aux montants que vous nous avez versés durant les 12 mois précédant l’événement à l’origine de la réclamation. Cette clause ne limite pas les responsabilités qui ne peuvent être exclues légalement.
        </p>
      </section>

      <section className="stack-gap-sm">
        <h3 className="text-lg font-semibold text-text-primary">13. Indemnisation</h3>
        <p>
          Vous acceptez de nous indemniser contre toute réclamation liée à vos contenus, à l’usage des sorties ou à la violation des présentes Conditions. Cette obligation s’applique notamment si vous déclarez à tort avoir obtenu une autorisation. Vous répondez uniquement des conséquences qui vous sont imputables. MaxVideoAI reste responsable de ses propres manquements. Vous conservez vos droits impératifs de consommateur.
        </p>
      </section>

      <section className="stack-gap-sm">
        <h3 className="text-lg font-semibold text-text-primary">14. Résiliation</h3>
        <p>
          Vous pouvez arrêter d’utiliser le Service à tout moment. Nous pouvons suspendre ou couper l’accès en cas de violation, de risque pour le Service ou d’obligation légale. Les clauses relatives à la propriété intellectuelle, aux exclusions, à la responsabilité et à l’indemnisation survivent à la résiliation.
        </p>
      </section>

      <section className="stack-gap-sm">
        <h3 className="text-lg font-semibold text-text-primary">15. Droit applicable &amp; juridiction</h3>
        <p>La loi applicable et les tribunaux compétents dépendent des règles qui régissent votre contrat. Vous conservez les protections impératives et les possibilités de saisine que ces règles accordent aux consommateurs.</p>
      </section>

      <section id="withdrawal" className="stack-gap-sm">
        <h3 className="text-lg font-semibold text-text-primary">16. Droits consommateurs &amp; rétractation</h3>
        <p>Pour un achat en ligne en tant que consommateur dans l’Union européenne, vous disposez en principe de 14 jours calendaires à compter de la conclusion du contrat pour vous rétracter sans justification. D’autres droits impératifs peuvent s’appliquer dans votre pays de résidence.</p>
        <p>Avant la fin du délai, envoyez une déclaration claire de votre décision par courriel à l’adresse ci-dessus ou par courrier à l’adresse figurant sur le formulaire de rétractation ci-dessous. Vous pouvez utiliser le formulaire type. Identifiez l’achat et gardez une preuve de l’envoi. Une demande de remboursement commercial suit une procédure distincte.</p>
        <p>Pour une prestation payante commencée à votre demande expresse avant la fin du délai, un montant proportionnel au service déjà fourni peut être dû si vous avez reçu les informations requises. Vous ne perdez ce droit qu’après exécution complète, avec votre accord exprès préalable et la reconnaissance de cette conséquence.</p>
        <p>Pour un contenu numérique payant sans support matériel, le droit de rétractation peut prendre fin dès le début de la fourniture si vous avez donné votre accord exprès préalable, reconnu la perte de ce droit et reçu la confirmation requise sur un support durable. La seule utilisation de crédits ne suffit pas à établir ces conditions.</p>
        <p>En cas de rétractation, les sommes dues sont remboursées dans les 14 jours calendaires suivant la notification, par le moyen de paiement initial, sauf accord exprès pour un autre moyen sans frais. En cas de défaut de conformité, vous pouvez demander une mise en conformité gratuite et, dans les cas prévus par la loi, une réduction du prix ou la résolution du contrat.</p>
        <WithdrawalForm locale="fr" />
      </section>

      <section className="stack-gap-sm">
        <h3 className="text-lg font-semibold text-text-primary">17. Modifications &amp; nouveau consentement</h3>
        <p>Nous vous informerons des changements importants. Selon leur nature, nous pourrons vous demander d’accepter les nouvelles conditions lors de votre connexion.</p>
      </section>

      <section className="stack-gap-sm">
        <h3 className="text-lg font-semibold text-text-primary">18. Contact</h3>
        <p>
          Questions sur ces Conditions ? Écrivez à{' '}
          <a className="font-medium underline" href={`mailto:${email}`}>{email}</a>
          .
        </p>
      </section>
    </article>
  );
}
