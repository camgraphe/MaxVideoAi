import { ArrowUpRight, ChevronDown } from 'lucide-react';
import type { AppLocale } from '@/i18n/locales';
import type { StudioAssistanceStatus, studioCreditTariffForModel } from '@/lib/studio/assistance-contract';
import { getMcpIntegration } from '@/lib/mcp-integration-registry';
import { buildMarketingLocaleSwitchHref } from '@/lib/i18n/marketing-locale-switch';
import styles from './studio-assistance-credits.module.css';

const guides = (['chatgpt','claude','codex'] as const).map(getMcpIntegration)
  .filter(item => item.site.publication === 'live' && item.installation.directMcp === 'available');

type Props = {
  locale: AppLocale;
  mode: string;
  price: ReturnType<typeof studioCreditTariffForModel>;
  launch: StudioAssistanceStatus['launch'];
  tasksEnabled?: boolean;
  composer: boolean;
};

export function MiloCreditTerms({locale, mode, price, launch, tasksEnabled, composer}: Props) {
  const t = (en:string,fr:string,es:string) => locale === 'fr' ? fr : locale === 'es' ? es : en;
  const href = (pathname:string, hash='') => 'https://maxvideoai.com'+buildMarketingLocaleSwitchHref({pathname,targetLocale:locale,hash});
  const end = launch && new Intl.DateTimeFormat(locale,{day:'numeric', month:'long', year:'numeric',timeZone:'UTC'}).format(new Date(launch.endsAt));

  return <details className={styles.terms}>
    <summary>{t('How credits & pricing work','Comprendre les crédits et les tarifs','Cómo funcionan los créditos y las tarifas')}
      <ChevronDown size={15} aria-hidden="true"/>
    </summary>
    <p>{t(
      'Studio and Create share one Milo balance. Included credits reset each calendar month in UTC. Unused monthly credits expire. Purchased packs never expire and never refill automatically.',
      'Studio et Create partagent le même solde Milo. Les crédits inclus se renouvellent chaque mois en UTC, sans report. Les packs achetés restent disponibles sans expiration ni recharge automatique.',
      'Studio y Create comparten el saldo de Milo. Los créditos incluidos se renuevan cada mes en UTC y no se acumulan. Los packs comprados no caducan ni se recargan automáticamente.'
    )}</p>
    {mode !== 'Lite' && <>
      <p>{launch ? t(
        'Usage is billed at cost and rounded down to whole cents per message. Launch offer through ',
        'Le coût réel de chaque message est arrondi au centime inférieur. Offre de lancement jusqu’au ',
        'Se cobra el coste real por mensaje, redondeado al céntimo inferior. Oferta de lanzamiento hasta el '
      ) : t(
        'A longer conversation or more references can cost more. We add up the calls for each message and round up to the next cent.',
        'Les longues conversations et les références peuvent coûter davantage. Le total des appels par message est arrondi au centime supérieur.',
        'Las conversaciones largas y las referencias pueden costar más. Sumamos las llamadas de cada mensaje y redondeamos al céntimo superior.'
      )}{launch && <><time dateTime={launch.endsAt}>{end}</time>.</>}</p>
      <p>{mode} · {t('Per million tokens','Par million de jetons','Por millón de tokens')}
        {' · $'}{price.noncachedInputUsdPerMillion} {t('input','entrée','entrada')}
        {' · $'}{price.cachedInputUsdPerMillion} {t('cached input','entrée en cache','entrada en caché')}
        {'cacheWriteUsdPerMillion' in price && <>{' · $'}{price.cacheWriteUsdPerMillion} {t('cache write','écriture en cache','escritura en caché')}</>}
        {' · $'}{price.outputUsdPerMillion} {t('output including reasoning','sortie avec raisonnement','salida incluido el razonamiento')}.
      </p>
    </>}
    <p>{composer ? t(
      'Stopping the wait does not cancel a request already sent. Use Check reply to recover it without sending it twice.',
      'Arrêter l’attente n’annule pas une demande déjà envoyée. Vérifiez la réponse pour la récupérer sans renvoi.',
      'Dejar de esperar no cancela una solicitud enviada. Comprueba la respuesta para recuperarla sin repetir la solicitud.'
    ) : tasksEnabled ? t(
      'When you resume a request, previous usage still counts. You decide whether to raise its credit limit.',
      'Quand vous reprenez une demande, les crédits déjà utilisés restent décomptés. Vous décidez si vous relevez le plafond.',
      'Al reanudar una solicitud se conserva el consumo anterior. Tú decides si aumentas su límite de créditos.'
    ) : t(
      'One message may need up to four calls, including retries.',
      'Un message peut demander jusqu’à quatre appels, nouvelles tentatives comprises.',
      'Un mensaje puede necesitar hasta cuatro llamadas, incluidos los reintentos.'
    )}</p>
    <div className={styles.mcp}>
      <a href={href('/mcp')} target="_blank" rel="noopener noreferrer">
        {t('Use your own assistant via MCP','Utilisez votre assistant via MCP','Usa tu asistente mediante MCP')} <ArrowUpRight size={13} aria-hidden/>
      </a>
      <nav aria-label={t('MCP connection guides','Guides de connexion MCP','Guías de conexión MCP')}>
        {guides.map(item => <a key={item.id} href={href(item.englishPath,'setup')} target="_blank" rel="noopener noreferrer">{item.label}</a>)}
      </nav>
      <p>{t('Your assistant’s plan and usage limits apply.','Les conditions et limites de votre assistant s’appliquent.','Se aplican el plan y los límites de tu asistente.')}</p>
    </div>
  </details>;
}
