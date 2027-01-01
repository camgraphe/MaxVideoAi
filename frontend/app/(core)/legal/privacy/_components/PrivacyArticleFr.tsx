import Link from 'next/link';
import { readPublicLegalProvider } from '@/server/public-legal-provider';
import type { PrivacyBodyProps } from './PrivacyArticle';

export function PrivacyArticleFr({
  links,
}: {
  version: string;
  effective: string | null;
  links: PrivacyBodyProps['links'];
}) {
  const { email } = readPublicLegalProvider();
  return (
    <article className="stack-gap-lg text-base leading-relaxed text-text-secondary">
      <p>
        Cette Politique explique comment MaxVideoAI (« nous ») collecte, utilise, partage et protège vos données personnelles lorsque vous visitez maxvideoai.com, ouvrez un compte, achetez des crédits
        ou générez des sorties IA.
      </p>

      <section className="stack-gap-sm">
        <h3 className="text-lg font-semibold text-text-primary">1. Périmètre</h3>
        <p>
          La Politique couvre les traitements effectués dans l’espace de travail MaxVideoAI : gestion de compte, facturation, analytics, génération de contenu et support.
        </p>
      </section>

      <section className="stack-gap-sm">
        <h3 className="text-lg font-semibold text-text-primary">2. Données traitées</h3>
        <ul className="ml-5 list-disc space-y-2">
          <li>
            <strong>Compte &amp; identité :</strong> nom, e-mail, empreinte de mot de passe, pays/région, langue.
          </li>
          <li>
            <strong>Transactionnel :</strong> opérations du wallet, recharges, reçus (montant, devise, taxes, horodatage), identifiants de jobs.
          </li>
          <li>
            <strong>Paiements :</strong> traités par Stripe ; nous conservons les identifiants Stripe et des métadonnées minimales, jamais le numéro complet de carte.
          </li>
          <li>
            <strong>Usage &amp; télémétrie :</strong> informations appareil, IP, user-agent, localisation approximative, flags, diagnostics d’erreur, journaux.
          </li>
          <li>
            <strong>Contenu :</strong> prompts, entrées, sorties générées et fichiers téléversés nécessaires à la prestation.
          </li>
          <li>
            <strong>Consentements &amp; préférences :</strong> versions légales acceptées, choix cookies, opt-in marketing, devise préférée.
          </li>
        </ul>
      </section>

      <section className="stack-gap-sm">
        <h3 className="text-lg font-semibold text-text-primary">3. Finalités &amp; bases légales (RGPD)</h3>
        <ul className="ml-5 list-disc space-y-2">
          <li>
            <strong>Fournir le Service :</strong> gestion de compte, wallet, jobs vidéo, support — base légale : contrat.
          </li>
          <li>
            <strong>Paiements &amp; prévention de la fraude :</strong> traitement des paiements, surveillance — bases : contrat, intérêt légitime, obligation légale.
          </li>
          <li>
            <strong>Analytics &amp; amélioration produit :</strong> mesure d’usage pour améliorer les fonctionnalités — bases : consentement pour les cookies non essentiels ; sinon intérêt légitime avec garanties.
          </li>
          <li>
            <strong>E-mails marketing :</strong> envoi d’actualités produit lorsque vous y consentez — base : consentement (retirable à tout moment).
          </li>
          <li>
            <strong>Conformité &amp; sécurité :</strong> obligations légales, archivage, réponse aux incidents — bases : obligation légale et intérêt légitime.
          </li>
        </ul>
      </section>

      <section className="stack-gap-sm">
        <h3 className="text-lg font-semibold text-text-primary">4. Conservation</h3>
        <ul className="ml-5 list-disc space-y-2">
          <li><strong>Compte et espace de travail :</strong> les données de compte, projets, conversations et médias sont conservés pour fournir votre espace, l’historique et les téléchargements. Vous pouvez demander leur effacement.</li>
          <li><strong>Revue interne des assistants :</strong> les personnes habilitées peuvent examiner les échanges avec Milo et Studio et leur contexte pour repérer les problèmes et améliorer le service. L’accès à la revue détaillée expire 90 jours après l’échange. Les copies supplémentaires de contexte et les notes libres des évaluateurs deviennent supprimables après 90 jours ; un nettoyage programmé s’exécute chaque heure par lots. Cela ne supprime pas les conversations originales de votre espace, les médias, les données de reprise des opérations ni les justificatifs de facturation, qui ont leurs propres finalités et règles de conservation.</li>
          <li><strong>Documents comptables :</strong> Nous conservons les factures et leurs justificatifs pendant les délais légaux applicables à l’opération et à l’exercice concernés. Au-delà, nous conservons uniquement les pièces nécessaires à un contrôle ou à un litige en cours, ou exigées par la loi.</li>
          <li><strong>Journaux techniques et sauvegardes :</strong> leur conservation dépend du service concerné et des besoins de sécurité, de reprise et des obligations légales.</li>
        </ul>
        <p>Une demande de suppression est enregistrée pour traitement ; elle n’efface pas à elle seule toutes les données. L’expiration d’un devis ou d’un lien, ou le retrait d’une galerie, n’efface pas automatiquement les copies stockées.</p>
      </section>

      <section className="stack-gap-sm">
        <h3 className="text-lg font-semibold text-text-primary">5. Prestataires</h3>
        <p>L’hébergement, le stockage, l’authentification, les paiements et les e-mails utilisent les services de notre liste de prestataires. Selon la fonctionnalité, les fournisseurs IA reçoivent les prompts, réglages et références nécessaires à la génération. Milo, dans les générateurs et dans Studio, transmet à OpenAI les messages, le modèle et les réglages choisis, le contexte utile du brouillon, du projet et de l’historique, ainsi que les références ou extraits sélectionnés pour l’assistance et les analyses demandées.</p>
        <p>Lorsqu’un client utilise un visage ou une voix comme référence, le prestataire qui réalise la génération reçoit le média et traite les données du visage ou de la voix nécessaires au résultat demandé. Par exemple, BytePlus traite ces données pour les requêtes Seedance que nous lui transmettons. Si vous êtes la personne représentée, vous pouvez nous signaler un usage non autorisé ou retirer votre consentement pour de futures utilisations en nous contactant aux coordonnées ci-dessous, même sans compte.</p>
        <p><Link href={links.subprocessorsHref} className="text-brand underline hover:text-brandHover">Prestataires et données concernées</Link>.</p>
        <p>Si vous utilisez un assistant externe via MCP, les données traitées par cet assistant relèvent aussi de sa propre politique de confidentialité.</p>
      </section>

      <section className="stack-gap-sm">
        <h3 className="text-lg font-semibold text-text-primary">6. Transferts internationaux</h3>
        <p>
          Si les données sortent de l’EEE/Royaume-Uni, nous utilisons des garanties appropriées (clauses contractuelles types) et des mesures complémentaires si nécessaire.
        </p>
      </section>

      <section className="stack-gap-sm">
        <h3 className="text-lg font-semibold text-text-primary">7. Sécurité</h3>
        <p>
          Nous appliquons des mesures techniques et organisationnelles (chiffrement en transit, contrôle d’accès, principe du moindre privilège, monitoring, réponse aux incidents). Aucun système
          n’étant infaillible, nous recommandons des mots de passe forts et, lorsque disponible, la double authentification.
        </p>
      </section>

      <section className="stack-gap-sm">
        <h3 className="text-lg font-semibold text-text-primary">8. Cookies &amp; technologies similaires</h3>
        <p>
          Avec votre consentement à la mesure d’audience et à la publicité, nous partageons avec OpenAI une référence de clic publicitaire et les inscriptions confirmées ou recharges de portefeuille payées pour mesurer les résultats publicitaires. Ces événements comprennent une référence pseudonyme, la date et, pour les paiements, le montant et la devise. Cette intégration ne transmet pas votre e-mail, téléphone, prompts ou médias générés.
        </p>
        <p>
          Nous utilisons des cookies essentiels pour faire fonctionner le site et, avec votre accord, des cookies d’analyse/publicité. Vous pouvez retirer votre consentement via la bannière ou les
          paramètres. Voir la{' '}
          <Link href={links.cookiesHref} className="text-brand underline hover:text-brandHover">
            Politique cookies
          </Link>{' '}
          pour plus de détails.
        </p>
      </section>

      <section className="stack-gap-sm">
        <h3 className="text-lg font-semibold text-text-primary">9. Vos droits (UE/EEE/R.-U.)</h3>
        <p>
          Selon la loi applicable, vous pouvez demander l’accès, la rectification, l’effacement, la limitation, l’opposition ou la portabilité. Vous pouvez retirer votre consentement à tout moment en
          écrivant à{' '}
          <a className="font-medium underline" href={`mailto:${email}`}>{email}</a>
          . Dans l’Union européenne, vous pouvez saisir une autorité de protection des données, notamment celle de votre résidence habituelle, de votre lieu de travail ou du lieu de la violation présumée. Vous pouvez aussi contacter l’<a className="underline" href="https://www.aepd.es/">Agencia Española de Protección de Datos (AEPD)</a>.
        </p>
      </section>

      <section className="stack-gap-sm">
        <h3 className="text-lg font-semibold text-text-primary">10. Mineurs</h3>
        <p>Le Service est réservé aux adultes de 18 ans ou plus, ou ayant atteint l’âge de la majorité dans leur pays s’il est plus élevé. Si vous pensez qu’un mineur nous a fourni des données personnelles, contactez-nous afin que nous puissions examiner la situation et supprimer les données concernées.</p>
      </section>

      <section className="stack-gap-sm">
        <h3 className="text-lg font-semibold text-text-primary">11. Évolutions</h3>
        <p>Nous vous informerons des changements importants dans l’application ou par courriel. Cette politique décrit le traitement de vos données. Si une nouvelle finalité repose sur votre consentement, nous vous le demanderons séparément. Vous pouvez le retirer sans remettre en cause la licéité des traitements effectués avant ce retrait.</p>
      </section>

      <section className="stack-gap-sm">
        <h3 className="text-lg font-semibold text-text-primary">12. Contact</h3>
        <p>
          Question sur la confidentialité ? Écrivez à{' '}
          <a className="font-medium underline" href={`mailto:${email}`}>{email}</a>
          .
        </p>
      </section>
    </article>
  );
}
