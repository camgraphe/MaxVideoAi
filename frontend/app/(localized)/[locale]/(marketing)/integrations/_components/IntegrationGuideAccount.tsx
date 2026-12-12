import Image from 'next/image';
import Link from 'next/link';
import type { AppLocale } from '@/i18n/locales';
import { guideLabels } from '../_content/guide-presentation';

const accountSetup = {
  en: { joining: 'To get started,', credit: 'You can plan your video before you top up.', shared: 'All connected tools use the same balance and library.', link: 'Manage credits' },
  fr: { joining: 'Pour commencer,', credit: 'Vous pouvez préparer votre projet avant de payer.', shared: 'Le solde et la bibliothèque sont partagés entre vos outils.', link: 'Gérer les recharges' },
  es: { joining: 'Para empezar,', credit: 'Puedes planear el video antes de hacer una recarga.', shared: 'Tus herramientas comparten el saldo y la biblioteca.', link: 'Administrar créditos' },
};

export function IntegrationGuideAccount({ locale, plugin = false, inline = false }: { locale: AppLocale; plugin?: boolean; inline?: boolean }) {
  const copy = guideLabels[locale];
  if (inline) {
    const setup = accountSetup[locale];
    return <p className="guide-account-links">
      {setup.joining} <Link href={`/login?mode=signin&lang=${locale}`}>{copy.signin}</Link> {copy.or}{' '}
      <Link href={`/login?mode=signup&lang=${locale}`}>{copy.signup}</Link>.{' '}
      {setup.credit} {setup.shared} <Link href="/billing">{setup.link}</Link>
    </p>;
  }
  return <div className="guide-account-strip">
    <Image src="/assets/branding/logo-mark.svg" width={24} height={24} alt="" aria-hidden="true" />
    <div><p>{plugin ? copy.pluginAccount : copy.account} <Link href={`/login?mode=signin&lang=${locale}`}>{copy.signin}</Link> {copy.or}{' '}
      <Link href={`/login?mode=signup&lang=${locale}`}>{copy.signup}</Link>.</p>
      <p><Link href="/billing">{copy.billing}</Link> {copy.shared}</p>
    </div>
  </div>;
}
