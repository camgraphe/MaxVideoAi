import React from 'react';
import type { AppLocale } from '@/i18n/locales';
import { localizePathFromEnglish } from '@/lib/i18n/paths';
import { isCreatorPublicPathAvailable } from '@/lib/toolbox/creator-availability';
import { getToolArtwork } from '../toolbox-art';
import { ToolGuides } from './ToolGuides.client';

export function ToolGuideMenu({ locale, active, onHub = false }: { locale: AppLocale; active?: string; onHub?: boolean }) {
  const t = (en: string, fr: string, es: string) => ({ en, fr, es })[locale];
  const guides = [
    ['storyboard', t('Plan a video in shots', 'Découper une scène en plans', 'Planificar una escena por planos')],
    ['character-builder', t('Keep a character consistent', 'Garder le même personnage', 'Mantener el mismo personaje')],
    ['recast', t('Recast a character in a video', 'Changer le personnage d’une vidéo', 'Cambiar un personaje en un video')],
    ['angle', t('Change the camera angle', 'Changer le point de vue', 'Cambiar el ángulo de cámara')],
    ['video-restoration', t('Repair a video', 'Réparer une vidéo', 'Reparar un video')],
    ['upscale', t('Upscale an image or video', 'Augmenter la résolution', 'Aumentar la resolución')],
    ['background-removal', t('Remove a background', 'Supprimer un arrière-plan', 'Eliminar el fondo')],
    ['subtitles', t('Add subtitles to a video', 'Sous-titrer une vidéo', 'Agregar subtítulos a un video')],
    ['lip-sync', t('Sync a face to a voice', 'Synchroniser les lèvres et la voix', 'Sincronizar los labios con una voz')],
    ['product-photo-editor', t('Restyle a product photo', 'Retoucher une photo produit', 'Editar una foto de producto')],
    ['product-video-editor', t('Edit a product video', 'Modifier une vidéo produit', 'Editar un video de producto')],
    ['video-focus-fix', t('Bring a shot back into focus', 'Corriger la mise au point', 'Recuperar el enfoque')],
    ['motion-transfer', t('Transfer motion to a character', 'Transférer un mouvement', 'Transferir movimiento a un personaje')],
  ] as const;
  const entries = guides
    .filter(([key]) => isCreatorPublicPathAvailable(`/tools/${key}`))
    .map(([key, title]) => ({
      title,
      href: localizePathFromEnglish(locale, `/tools/${key}`),
      source: getToolArtwork(key),
      current: key === active,
    }));
  return (
    <ToolGuides
      label={t('Tool guides', 'Guides des outils', 'Guías de herramientas')}
      close={t('Close guides', 'Fermer les guides', 'Cerrar guías')}
      all={t('Explore all tools', 'Tous les outils', 'Ver todas las herramientas')}
      allHref={onHub ? '#workshops' : localizePathFromEnglish(locale, '/tools')}
      inPage={Boolean(active) || onHub}
      entries={entries}
    />
  );
}
