import { Plus } from 'lucide-react';
import { CopyPromptButton } from '@/components/CopyPromptButton';
import type { AppLocale } from '@/i18n/locales';

const requests = {
  en: [
    { label: 'I have a photo', prompt: 'Animate my photo with a slow camera move.' },
    { label: 'My clip is on my computer', prompt: 'I have a clip on my computer. I’d like to add subtitles so people can watch it with the sound off.' },
  ],
  fr: [
    { label: 'J’ai une photo', prompt: 'Anime ma photo avec un léger mouvement de caméra.' },
    { label: 'Mon clip est sur mon ordinateur', prompt: 'J’ai un clip sur mon ordinateur. Je voudrais le sous-titrer pour qu’on puisse le regarder sans le son.' },
  ],
  es: [
    { label: 'Tengo una foto', prompt: 'Anima mi foto con un movimiento de cámara suave.' },
    { label: 'Tengo un video en mi computadora', prompt: 'Tengo un video en mi computadora. Quiero agregarle subtítulos para que se entienda sin sonido.' },
  ],
} satisfies Record<AppLocale, { label: string; prompt: string }[]>;

export function ReferenceFirstRequests({ locale, copyLabel, copiedLabel }: {
  locale: AppLocale;
  copyLabel: string;
  copiedLabel: string;
}) {
  return (
    <div className="mt-5 border-t border-hairline">
      {requests[locale].map(({ label, prompt }) => (
        <details key={label} name="first-video-reference" className="border-b border-hairline">
          <summary className="cursor-pointer py-3 text-sm font-semibold text-text-primary">
            {label}<Plus size={17} aria-hidden="true" />
          </summary>
          <div className="pb-4">
            <p className="mb-3 text-base leading-6 text-text-secondary">{prompt}</p>
            <CopyPromptButton prompt={prompt} copyLabel={copyLabel} copiedLabel={copiedLabel} />
          </div>
        </details>
      ))}
    </div>
  );
}
