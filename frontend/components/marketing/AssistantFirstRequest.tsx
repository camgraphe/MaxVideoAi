import { CopyPromptButton } from '@/components/CopyPromptButton';
import { ReferenceFirstRequests } from '@/components/marketing/mcp/ReferenceFirstRequests';
import { firstVideoRequest } from '@/components/marketing/mcp/first-video-request';
import type { AppLocale } from '@/i18n/locales';

type FirstRequestCopy = {
  eyebrow: string;
  title: string;
  intro: string;
  copyLabel: string;
  copiedLabel: string;
  note: string;
  proofLabel: string;
};

const COPY: Record<AppLocale, FirstRequestCopy> = {
  en: {
    eyebrow: 'YOUR FIRST VIDEO',
    title: 'Turn your project into a Reel.',
    intro: 'Once MaxVideoAI is connected, try this in the conversation where you described your project. Starting a new chat? Add a sentence about what you do.',
    copyLabel: 'Copy my first request',
    copiedLabel: 'Request copied',
    note: 'Planning is free on MaxVideoAI. Generation uses your MaxVideoAI credits after you approve the exact price.',
    proofLabel: 'See a real result displayed in Claude',
  },
  fr: {
    eyebrow: 'VOTRE PREMIÈRE VIDÉO',
    title: 'Présentez votre activité en un Reel.',
    intro: 'Une fois MaxVideoAI connecté, essayez cette demande dans la discussion où vous avez décrit votre projet. Vous partez d’une nouvelle discussion ? Ajoutez une phrase sur votre activité.',
    copyLabel: 'Copier ma première demande',
    copiedLabel: 'Demande copiée',
    note: 'La préparation est gratuite sur MaxVideoAI. La génération utilise vos crédits MaxVideoAI après validation du prix exact.',
    proofLabel: 'Voir un résultat réel affiché dans Claude',
  },
  es: {
    eyebrow: 'TU PRIMER VIDEO',
    title: 'Presenta lo que haces en un reel.',
    intro: 'Tras conectar MaxVideoAI, prueba esta petición en la conversación donde describiste tu proyecto. Si empiezas un chat nuevo, añade una frase sobre lo que haces.',
    copyLabel: 'Copiar mi primera petición',
    copiedLabel: 'Petición copiada',
    note: 'La planificación es gratuita en MaxVideoAI. La generación utiliza tus créditos de MaxVideoAI cuando autorizas el precio exacto.',
    proofLabel: 'Ver un resultado real mostrado en Claude',
  },
};

export function AssistantFirstRequest({ locale, proofHref, showReferences }: { locale: AppLocale; proofHref?: string; showReferences: boolean }) {
  const copy = COPY[locale];

  return (
    <section id="first-video" className="scroll-mt-24 border-b border-hairline bg-surface py-12">
      <div className="container-page grid max-w-[1120px] gap-6 lg:grid-cols-[0.85fr_1.15fr] lg:items-start">
        <div>
          <p className="text-xs font-semibold uppercase tracking-micro text-brand">{copy.eyebrow}</p>
          <h2 className="mt-3 text-3xl font-semibold text-text-primary">{copy.title}</h2>
          <p className="mt-4 text-base leading-7 text-text-secondary">{copy.intro}</p>
          {proofHref ? (
            <a href={proofHref} className="mt-4 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-brand underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              {copy.proofLabel}<span aria-hidden="true">→</span>
            </a>
          ) : null}
        </div>
        <div className="rounded-2xl border border-hairline bg-bg p-5 sm:p-6" data-assistant-first-request>
          <p id="assistant-first-request-text" className="select-text text-base leading-7 text-text-primary">{firstVideoRequest[locale]}</p>
          <div className="mt-5">
            <CopyPromptButton
              promptElementId="assistant-first-request-text"
              copyLabel={copy.copyLabel}
              copiedLabel={copy.copiedLabel}
            />
          </div>
          {showReferences && <ReferenceFirstRequests locale={locale} copyLabel={copy.copyLabel} copiedLabel={copy.copiedLabel} />}
          <p className="mt-4 text-xs leading-5 text-text-secondary">{copy.note}</p>
        </div>
      </div>
    </section>
  );
}
