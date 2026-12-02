import Image from 'next/image';
import Link from 'next/link';
import { ArrowDown, ArrowRight, ArrowUpRight, ChevronDown } from 'lucide-react';
import { CREATOR_REWARD_POLICY as policy } from '@/lib/creator-rewards-contract';
import { editorialPosts, platformNames } from '../_lib/gallery';
import styles from '../creators.module.css';
import program from './program.module.css';

const money = (cents: number) =>
  (cents / 100).toLocaleString('fr-FR', { minimumFractionDigits: cents % 100 ? 2 : 0 }) + ' $';
const count = (n: number) => n.toLocaleString('fr-FR');
const showcase = ['officiel-pr-074', 'officiel-rs-mamie-parkour-001', 'officiel-rs-alpagas-dontcrydance-001']
  .map((id) => editorialPosts.find((post) => post.id === id))
  .flatMap((post) => (post?.image ? [{ ...post, image: post.image }] : []));

export function CreatorProgram() {
  const example = policy.viewTiers[Math.min(1, policy.viewTiers.length - 1)];
  const networks = policy.eligiblePlatforms.map((p) => platformNames[p]);
  const [first, second] = networks;
  const exampleTotal =
    policy.welcomeCents + policy.originalCents + (second ? policy.crosspostCents : 0) + example.bonusCents;
  const payments = [
    { label: 'À l’admission', amount: policy.welcomeCents, detail: 'Pour préparer ta première publication.' },
    {
      label: 'Par création originale',
      amount: policy.originalCents,
      detail: 'Dès que l’équipe valide ton post.',
    },
    ...(second
      ? [
          {
            label: 'Par republication',
            amount: policy.crosspostCents,
            detail: 'Pour la même création sur un autre réseau éligible.',
          },
        ]
      : []),
  ];

  return (
    <>
      <header className={program.hero}>
        <div className={program.heroCopy}>
          <p className={program.eyebrow}>Programme créateurs</p>
          <h1>
            Des crédits pour
            <br />
            <em>tes publications.</em>
          </h1>
          <p className={program.intro}>
            Tu publies un tuto, un montage ou un avis sur MaxVideoAI&nbsp;? Gagne des crédits pour réaliser
            tes prochaines vidéos avec Seedance 2.0 Mini et Fast.
          </p>
          <div className={program.heroActions}>
            <Link href="?vue=credits" className={styles.cta}>
              Demander une place <ArrowRight size={17} aria-hidden="true" />
            </Link>
            <a href="#recompenses" className={styles.inlineLink}>
              Voir les récompenses <ArrowDown size={15} aria-hidden="true" />
            </a>
          </div>
        </div>
        <figure className={program.showcase}>
          <div className={program.stills}>
            {showcase.map((post, index) => (
              <a
                key={post.id}
                href={post.url}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Voir « ${post.title} » sur ${platformNames[post.platform]} (nouvel onglet)`}
              >
                <Image
                  src={post.image}
                  alt=""
                  fill
                  priority={index === 1}
                  sizes="(max-width: 700px) 34vw, (max-width: 1279px) 19vw, 220px"
                />
                <span className={program.stillLink}>
                  <ArrowUpRight size={15} aria-hidden="true" />
                </span>
                <span className={program.stillTitle}>{post.title}</span>
              </a>
            ))}
          </div>
          <figcaption>
            <span>Extraits des comptes MaxVideoAI</span>
            <Link href="?vue=galerie">
              Voir la galerie <ArrowRight size={14} aria-hidden="true" />
            </Link>
          </figcaption>
        </figure>
      </header>

      <section id="recompenses" className={program.rewards} aria-labelledby="titre-recompenses">
        <h2 id="titre-recompenses">Les récompenses</h2>
        <dl className={program.rates}>
          {payments.map(({ label, amount, detail }) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>
                <strong>{money(amount)}</strong>
                <p>{detail}</p>
              </dd>
            </div>
          ))}
        </dl>
      </section>

      <section className={program.reach} aria-labelledby="titre-bonus">
        <div>
          <h2 id="titre-bonus">Le bonus de vues</h2>
          <p>
            L’équipe retient le meilleur relevé de vues organiques sur une seule publication de ta création.
            Quand elle franchit le palier suivant, tu reçois la différence.
          </p>
        </div>
        <table>
          <caption className="sr-only">Paliers de vues organiques et bonus total par création</caption>
          <thead>
            <tr>
              <th scope="col">Vues vérifiées</th>
              <th scope="col">Bonus total</th>
            </tr>
          </thead>
          <tbody>
            {policy.viewTiers.map((tier) => (
              <tr key={tier.minViews}>
                <th scope="row">{count(tier.minViews)}</th>
                <td>{money(tier.bonusCents)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className={program.guide} aria-labelledby="titre-participer">
        <h2 id="titre-participer">Comment participer</h2>
        <ol>
          <li>
            <h3>Récupère ton lien</h3>
            <p>
              Demande une place dans ton espace créateur, puis copie ton lien personnel. Le pilote accueille{' '}
              {policy.admissions} personnes.
            </p>
          </li>
          <li>
            <h3>Publie ta création</h3>
            <p>
              Mentionne MaxVideoAI et l’avantage en crédits. Utilise la déclaration commerciale du réseau et
              place ton lien dans le post ou dans la bio vers laquelle tu renvoies.
            </p>
          </li>
          <li>
            <h3>Relie ton post</h3>
            <p>
              Dépose l’URL, indique où l’on voit ou entend MaxVideoAI et précise comment vérifier tes vues
              organiques. Pour une republication, sélectionne ta création d’origine.
            </p>
          </li>
        </ol>
        <details className={program.conditions}>
          <summary>
            Conditions du pilote <ChevronDown size={18} aria-hidden="true" />
          </summary>
          <div>
            <p>
              Les réseaux éligibles sont {networks.join(', ')}. Tu peux aussi proposer une publication sur X
              pour la galerie à titre volontaire.
            </p>
            <p>
              La bienvenue est valable {policy.welcomeDays} jours. Les crédits de publication et de vues
              expirent {policy.rewardDays} jours après leur attribution. Tu peux demander un nouveau relevé
              pendant les {policy.observationDays} jours suivant le dépôt de l’original.
            </p>
            <p>
              Le plafond est de {money(policy.lifetimeCents)} par créateur, avec une enveloppe totale de{' '}
              {money(policy.budgetCents)}. Chaque attribution doit tenir dans les deux plafonds.
            </p>
            {exampleTotal <= Math.min(policy.budgetCents, policy.lifetimeCents) && (
              <p>
                Par exemple, une première création validée sur {first}
                {second ? `, reprise sur ${second},` : ''} qui atteint {count(example.minViews)} vues
                organiques sur un réseau donne {money(exampleTotal)} de crédits, bienvenue comprise.
              </p>
            )}
          </div>
        </details>
      </section>
    </>
  );
}
