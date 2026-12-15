'use client';

import { useState } from 'react';
import { ExternalLink } from 'lucide-react';
import type { ModerationVideo } from '@/components/admin/moderation/moderation-types';
import { authFetch } from '@/lib/authFetch';

type ModerationVideoSeoCandidateButtonProps = {
  compact?: boolean;
  disabled?: boolean;
  enabled: boolean;
  onCandidateCreated: (videoId: string, outcome: 'existing' | 'created' | 'restored') => void;
  onError: (message: string | null) => void;
  video: ModerationVideo;
};

export function ModerationVideoSeoCandidateButton({
  compact = false,
  disabled = false,
  enabled,
  onCandidateCreated,
  onError,
  video,
}: ModerationVideoSeoCandidateButtonProps) {
  const [isSubmitting, setSubmitting] = useState(false);
  if (!enabled) return null;
  if (video.seoWatch || video.seoAction === 'check') {
    return <a target="_blank" rel="noopener" href={`/admin/video-seo?video=${encodeURIComponent(video.id)}`}>
      {video.seoWatch ? 'Ouvrir la fiche SEO' : 'Vérifier la fiche SEO'} <ExternalLink size={12}/>
    </a>;
  }
  if (!video.isPublishedOnSite) return null;
  const restore = video.seoAction === 'restore';
  const handleClick = async () => {
    if (disabled || isSubmitting) return;
    setSubmitting(true);
    onError(null);
    try {
      const response = await authFetch('/api/admin/video-seo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ videoId: video.id }),
      });
      const json = await response.json().catch(() => null);
      if (response.status === 409 && json?.existing) {
        onCandidateCreated(video.id, 'existing');
      } else if (response.ok && json?.ok) {
        onCandidateCreated(video.id, restore ? 'restored' : 'created');
      } else if (response.status === 401 || response.status === 403) {
        onError('Accès à la fiche SEO refusé. Vérifie ta session.');
      } else {
        onError(response.status === 404 ? 'La vidéo doit être publique et indexable pour créer la fiche.'
          : 'Impossible de préparer la fiche SEO. Vérifie la vidéo et réessaie.');
      }
    } catch {
      onError('Impossible de vérifier l’enregistrement de la fiche SEO. Recharge la création avant de réessayer.');
    } finally {
      setSubmitting(false);
    }
  };

  return <button type="button" className={compact ? 'ad-button text-xs' : 'ad-button'}
    title={restore ? 'Rétablir la fiche en conservant ses textes' : 'Préparer un brouillon sans demander son indexation'}
    onClick={handleClick} disabled={disabled || isSubmitting}>
    {isSubmitting ? 'Préparation…' : restore ? 'Rétablir la fiche SEO' : 'Créer la fiche SEO'}
  </button>;
}
