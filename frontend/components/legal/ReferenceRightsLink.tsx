import { defaultLocale, type AppLocale } from '@/i18n/locales';

const label: Record<AppLocale, string> = {
  en: 'Using a real person’s image or voice?',
  fr: 'Vous utilisez l’image ou la voix d’une personne réelle ?',
  es: '¿Usas la imagen o la voz de una persona real?',
};

export function ReferenceRightsLink({ locale }: { locale: AppLocale }) {
  const prefix = locale === defaultLocale ? '' : `/${locale}`;
  return (
    <a href={`${prefix}/legal/terms#reference-rights`} target="_blank" rel="noopener noreferrer"
      className="text-xs leading-relaxed text-text-muted underline underline-offset-2 hover:text-text-primary">
      {label[locale]}
    </a>
  );
}
