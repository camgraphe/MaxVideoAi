import Image from 'next/image';
import type { ReactNode } from 'react';
import type { AppLocale } from '@/i18n/locales';
import { PluginPrompts } from './PluginPrompts.client';

const copy = {
  en: {
    description: 'Create and edit AI media',
    group: 'MaxVideoAI plugin for ChatGPT',
    ideas: ['Turn this product photo into a cinematic video.', 'Create a character for my next video.', 'Add subtitles and a voiceover to this clip.'],
    copy: 'Copy prompt', copied: 'Prompt copied', manual: 'Select the text to copy it.',
  },
  fr: {
    description: 'Création et retouche par IA',
    group: 'Plugin MaxVideoAI pour ChatGPT',
    ideas: ['Transforme cette photo produit en vidéo façon cinéma.', 'Crée un personnage pour mon prochain film.', 'Ajoute des sous-titres et une voix off à ce clip.'],
    copy: 'Copier le prompt', copied: 'Prompt copié', manual: 'Sélectionnez le texte pour le copier.',
  },
  es: {
    description: 'Creación y edición con IA',
    group: 'Plugin de MaxVideoAI para ChatGPT',
    ideas: ['Convierte esta foto de producto en un video cinematográfico.', 'Crea un personaje para mi próximo video.', 'Agrega subtítulos y una voz en off a este clip.'],
    copy: 'Copiar prompt', copied: 'Prompt copiado', manual: 'Selecciona el texto para copiarlo.',
  },
};

export function ChatGptPluginListing({ locale, children }: { locale: AppLocale; children: ReactNode }) {
  const { description, group, ...prompts } = copy[locale];
  const mark = '/assets/branding/logo-mark.svg';
  return (
    <div className="mv-gpt-listing" role="group" aria-label={group}>
      <div className="mv-gpt-listing-head">
        <Image src={mark} width={52} height={52} alt="" aria-hidden="true" />
        <div><strong>MaxVideoAI</strong><span>{description}</span></div>
        {children}
      </div>
      <PluginPrompts {...prompts} mark={mark} />
    </div>
  );
}
