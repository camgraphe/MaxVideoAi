import type { StudioAssistanceProps } from './StudioAssistance.client';
import styles from './studio-assistance-credits.module.css';

type Props = Pick<StudioAssistanceProps,'locale'|'status'|'busy'|'error'|'refresh'> & {
  lite: boolean;
  unavailable: boolean;
};

export function MiloCreditNotices({locale,status,busy,error,refresh,lite,unavailable}: Props) {
  const t = (en:string,fr:string,es:string) => locale === 'fr' ? fr : locale === 'es' ? es : en;
  return <>
    {error && <div role="alert" className={styles.notice}>
      <p>{error === 'STALE' ? t(
        'Your credits or tariff changed. Refresh, then review your choice again.',
        'Vos crédits ou le tarif ont changé. Actualisez puis vérifiez votre choix.',
        'Tus créditos o la tarifa han cambiado. Actualiza los datos y revisa tu elección.'
      ) : error === 'WALLET_INSUFFICIENT' ? t(
        'Your MaxVideoAI balance cannot fund this pack. Top up your balance to continue.',
        'Votre solde MaxVideoAI ne suffit pas pour ce pack. Rechargez-le pour continuer.',
        'Tu saldo de MaxVideoAI no cubre este pack. Recárgalo para continuar.'
      ) : t(
        'We could not verify this operation. Refresh your credits before trying again.',
        'Nous n’avons pas pu vérifier cette opération. Actualisez vos crédits avant de réessayer.',
        'No hemos podido verificar la operación. Actualiza tu saldo antes de volver a intentarlo.'
      )}</p>
      <button type="button" className={styles.link} disabled={busy} onClick={() => void refresh()}>
        {t('Refresh usage','Actualiser l’utilisation','Actualizar consumo')}
      </button>
      {error === 'WALLET_INSUFFICIENT' && <a href="/billing" target="_blank" rel="noopener noreferrer">
        {t('Top up balance','Recharger le solde','Recargar saldo')}
      </a>}
    </div>}
    {!!status?.unresolvedCalls && <p role="status" className={styles.notice}>{t(
      'A previous cost needs verification. Reserved credits stay on hold until settlement or a support release.',
      'Un coût précédent doit être vérifié. Les crédits réservés restent bloqués jusqu’à confirmation ou restitution par le support.',
      'Hay un costo pendiente de revisión. Los créditos reservados siguen retenidos hasta la liquidación o la intervención del equipo de soporte.'
    )} <a href="/contact" target="_blank" rel="noopener noreferrer">{t('Contact support','Contacter le support','Contactar con soporte')}</a></p>}
    {unavailable && <p role="status" className={styles.notice}>{lite ? t(
      'Lite is temporarily unavailable. Your monthly and purchased credits stay intact.',
      'Lite est temporairement indisponible. Vous conservez vos crédits inclus et achetés.',
      'Lite no está disponible por el momento. Conservas tus créditos incluidos y comprados.'
    ) : t(
      'Included assistance is temporarily unavailable. Buying a pack will not restore free assistance. Your credits stay intact.',
      'L’assistance incluse est temporairement indisponible. Acheter un pack ne rétablit pas le service. Vos crédits sont conservés.',
      'La asistencia incluida no está disponible por el momento. Comprar un pack no restablece el servicio. Conservas tus créditos.'
    )}</p>}
    {!status && !error && <p role="status">{t('Checking your credits…','Vérification de vos crédits…','Consultando tus créditos…')}</p>}
    {status && (!status.enabled || !status.credits) && <p role="status">{t(
      'Milo credits are unavailable in this environment.',
      'Les crédits Milo sont indisponibles dans cet environnement.',
      'Los créditos de Milo no están disponibles en este entorno.'
    )}</p>}
  </>;
}
