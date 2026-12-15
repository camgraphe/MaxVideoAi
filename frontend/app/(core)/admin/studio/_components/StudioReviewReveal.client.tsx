'use client';

import { useState } from 'react';
import { AdminNotice } from '@/components/admin-system/feedback/AdminNotice';
import type { ReviewDetail, ReviewScope } from '@/server/admin-studio-review/contracts';
import { StudioReviewEvidence } from './StudioReviewEvidence';

export function StudioReviewReveal({ scope }: { scope: ReviewScope }) {
  const [detail, setDetail] = useState<ReviewDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function reveal() {
    if (loading) return;
    setLoading(true); setError(null);
    try {
      const response = await fetch('/api/admin/studio/review', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(scope), cache: 'no-store' });
      if (response.status === 410) {
        setDetail(null);
        throw new Error('La période de 90 jours a expiré. Le contenu détaillé est indisponible.');
      }
      if (!response.ok) throw new Error(response.status === 401 || response.status === 403 ? 'Accès administrateur requis.' : response.status === 404 ? 'Cette demande a été supprimée ou a expiré.' : 'Données ou journalisation indisponibles. Aucun contenu ouvert.');
      const payload = await response.json() as { detail: ReviewDetail };
      setDetail(payload.detail);
    } catch (failure) { setError(failure instanceof Error ? failure.message : 'Lecture indisponible.'); }
    finally { setLoading(false); }
  }
  return <div className="space-y-5">
    <AdminNotice>La lecture enregistre votre identité admin, la demande et l’heure. Les liens et secrets sont masqués. Le contenu privé reste limité au texte transmis, à la réponse visible et aux données techniques retenues.</AdminNotice>
    {error ? <div role="alert"><AdminNotice tone="error">{error}</AdminNotice></div> : null}
    {detail ? <><button type="button" className="ad-button" onClick={() => setDetail(null)}>Masquer</button><StudioReviewEvidence detail={detail} /></> : <button type="button" disabled={loading} onClick={() => void reveal()} className="ad-button" data-primary>{loading ? 'Enregistrement de l’accès…' : 'Lire le contenu'}</button>}
  </div>;
}
