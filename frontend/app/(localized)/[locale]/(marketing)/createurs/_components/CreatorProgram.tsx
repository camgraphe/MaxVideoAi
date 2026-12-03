import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight, ArrowUpRight, ChevronDown, Clapperboard, Play } from 'lucide-react';
import { CreatorCreditModels } from '@/components/creator-rewards/CreatorCreditModels';
import { CREATOR_CREDIT_MODELS } from '@/lib/creator-credit-engines';
import { CREATOR_REWARD_POLICY as policy } from '@/lib/creator-rewards-contract';
import { creatorYouTubeVerificationEnabled } from '@/server/creator-rewards/verification';
import { platformNames } from '../_lib/gallery';
import { creditAmount } from '@/lib/creator-reward-estimate';
import { CreatorPublishingGuide } from './CreatorPublishingGuide.client';
import { CreatorRewardEstimate } from './CreatorRewardEstimate.client';
import { CreatorLinkEntry } from './CreatorLinkEntry.client';
import s from './program.module.css';

export function CreatorProgram({ showConditions, localPreview }: { showConditions: boolean; localPreview: boolean }) {
  const youtubeTracking = creatorYouTubeVerificationEnabled();
  const networks = policy.eligiblePlatforms.map(key => ({ key, label: platformNames[key] ?? key }));

  return (
    <div className={s.program}>
      <div className={s.stage}>
        <header className={s.welcome}>
          <h1>Relie ta publication</h1>
          <p>Les Shorts, Reels et TikToks qui présentent MaxVideoAI peuvent te rapporter des crédits pour tes prochaines vidéos.</p>
          <CreatorLinkEntry eligiblePlatforms={policy.eligiblePlatforms} />
          <div className={s.welcomeLinks}>
            <Link href="?vue=credits">Demander une place <ArrowRight size={15} aria-hidden="true" /></Link>
            <a href="#preparer">Préparer ma publication</a>
          </div>
        </header>
        <Link className={s.cover} href="/fr/createurs?vue=galerie&film=officiel-pr-067#projection"
          aria-label="Voir Camping au bord du vide dans la galerie">
          <Image
            src="/assets/creators/films/pr-067-landscape.webp" fill priority alt="" aria-hidden="true"
            sizes="(max-width: 760px) 94vw, (max-width: 1279px) 46vw, 600px"
            className={s.coverArt}
          />
          <div className={s.filmLink}>
            <span className={s.playIcon}><Play size={16} fill="currentColor" aria-hidden="true" /></span>
            <span>Camping au bord du vide<small>Voir dans la galerie</small></span>
            <ArrowUpRight size={19} aria-hidden="true" />
          </div>
        </Link>
      </div>

      <details className={s.conditions} id="recompenses">
        <summary><span>Simuler mes crédits</span><ChevronDown size={18} aria-hidden="true" /></summary>
        <CreatorRewardEstimate policy={policy} />
      </details>

      <div className={s.tools} id="preparer">
        <CreatorPublishingGuide networks={networks} youtubeTracking={youtubeTracking} localPreview={localPreview} />
        <section id="mode-createur" className={s.generate} aria-labelledby="titre-mode-createur">
          <div className={s.panelTitle}><Clapperboard size={20} aria-hidden="true" /><h2 id="titre-mode-createur">Générer avec tes crédits créateurs</h2></div>
          {CREATOR_CREDIT_MODELS.length > 0 && (
            <p>Modèles et résolutions disponibles avec les crédits du programme.</p>
          )}
          <div className={s.models}><CreatorCreditModels /></div>
          {CREATOR_CREDIT_MODELS.length > 0 && (
            <Link className={s.generateAction} href="/app?creator=1">
              Générer en mode créateur <ArrowUpRight size={17} aria-hidden="true" />
            </Link>
          )}
        </section>
      </div>

      <details className={s.conditions} id="conditions-du-pilote" open={showConditions || undefined}>
        <summary><span>Conditions du pilote</span><ChevronDown size={18} aria-hidden="true" /></summary>
        <div className={s.policyGrid}>
          <div>
            <h3>Entrer dans le programme</h3>
            <p>Le pilote prévoit {policy.admissions} places. Demande la tienne dans ton espace créateur et récupère ton lien personnel.</p>
            <p>Les réseaux éligibles sont {networks.map(item => item.label).join(', ') || 'momentanément indisponibles'}. {policy.eligiblePlatforms.includes('x') ? '' : 'Tu peux proposer un post sur X pour la galerie à titre volontaire.'}</p>
          </div>
          <div>
            <h3>Publications et republications</h3>
            <p>Un original validé vaut {creditAmount(policy.originalCents)}. Chaque reprise de la même création sur un autre réseau éligible vaut {creditAmount(policy.crosspostCents)}.</p>
            <p>Jusqu’à {policy.monthlyPostLimit} publications récompensées par mois, reprises comprises. Le mois correspond à la date du dépôt en UTC. Tu peux toujours proposer d’autres liens.</p>
          </div>
          <div>
            <h3>Vues prises en compte</h3>
            <p>Le meilleur relevé organique sur une seule publication détermine le bonus de la création. Les vues publicitaires sont exclues. Au palier suivant, tu reçois la différence.</p>
            <p>Tes vues ont augmenté ? Dans « Mes publications », ouvre le post validé et choisis « Vérifier mon bonus ». Tu peux le faire pendant les {policy.observationDays} jours suivant le dépôt de l’original. Cette demande ne consomme aucune place dans ton quota mensuel.</p>
          </div>
          {policy.eligiblePlatforms.includes('youtube') && (
            <div>
              <h3>Suivi sur YouTube</h3>
              {youtubeTracking ? (
                <>
                  <p>Connecte ta chaîne dans ton espace et dépose le lien de ta première vidéo avant sa mise en public. MaxVideoAI peut ainsi vérifier la déclaration commerciale avant et après publication.</p>
                  <p>Une fois la vidéo validée, le suivi peut déclencher les crédits. Ton espace affiche les vues organiques confirmées par YouTube Analytics et le compteur public.</p>
                </>
              ) : <p>Pour le moment, l’équipe vérifie les liens YouTube. Le compteur public sert de repère. Le bonus dépend des vues organiques que l’équipe peut confirmer.</p>}
            </div>
          )}
          <div>
            <h3>Validité et plafonds</h3>
            <p>Les {creditAmount(policy.welcomeCents)} de bienvenue expirent après {policy.welcomeDays} jours. Les autres crédits sont valables {policy.rewardDays} jours à partir de leur attribution.</p>
            <p>Chaque attribution doit tenir dans les plafonds de {creditAmount(policy.lifetimeCents)} par créateur et de {creditAmount(policy.budgetCents)} pour tout le pilote.</p>
          </div>
        </div>
      </details>
    </div>
  );
}
