'use client';

import { useEffect, useState } from 'react';
import { creatorRequest } from '@/lib/creator-rewards-client';
import { Link2, Unlink2, Youtube } from 'lucide-react';
import space from './espace.module.css';

type Connection = {
  available: boolean;
  channel: { id: string; title: string; disconnectPending?: boolean } | null;
};
const api = '/api/creator-rewards/youtube';
const feedback: Record<string, string> = {
  denied: 'La connexion à YouTube a été annulée. Tu peux toujours déposer un lien.',
  error: 'La connexion à YouTube a échoué. Tu peux réessayer ou déposer simplement ton lien.',
  conflict: 'Cette chaîne est déjà associée à un autre compte MaxVideoAI.',
};

export function CreatorYouTubeConnection({ onRevocation }: { onRevocation: (message: string) => void }) {
  const [connection, setConnection] = useState<Connection | null>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    const outcome = new URLSearchParams(window.location.search).get('youtube');
    creatorRequest<Connection>(api, undefined, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        setConnection(result);
        if (outcome && Object.hasOwn(feedback, outcome)) setMessage(feedback[outcome]);
      })
      .catch(() => {
        if (!controller.signal.aborted && outcome)
          setMessage('Le statut de la connexion YouTube est momentanément indisponible.');
      });
    return () => controller.abort();
  }, []);
  if (!connection?.available && !connection?.channel && !message) return null;

  async function changeConnection() {
    if (!connection || busy) return;
    setBusy(true);
    setMessage('');
    try {
      if (connection.channel) {
        setConnection(await creatorRequest<Connection>(api, { action: 'disconnect' }));
        onRevocation('Chaîne YouTube déconnectée.');
      } else {
        const { authorizationUrl } = await creatorRequest<{ authorizationUrl: string }>(api, {
          action: 'connect',
        });
        window.location.assign(authorizationUrl);
      }
    } catch (error) {
      const explanation =
        error instanceof Error ? error.message : 'La connexion YouTube est momentanément indisponible.';
      if (connection.channel) {
        // Google may still be processing the revocation after local access was disabled.
        onRevocation(explanation);
      } else setMessage(explanation);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className={space.youtube}>
      <div className={space.channel}>
        <span className={space.channelIcon}>
          <Youtube size={20} aria-hidden="true" />
        </span>
        <div>
          <strong>{connection?.channel?.title || connection?.channel?.id || 'Chaîne YouTube'}</strong>
          <p>
            {connection?.channel
              ? connection.channel.disconnectPending
                ? 'Accès suspendu · déconnexion en attente'
                : 'Connectée · accès en lecture seule'
              : 'Autorise la lecture des vues de ta chaîne pour les vérifications automatiques.'}
          </p>
        </div>
      </div>
      {(connection?.channel || connection?.available) && (
        <button type="button" className={space.quietButton} disabled={busy} onClick={changeConnection}>
          {connection?.channel ? (
            <Unlink2 size={14} aria-hidden="true" />
          ) : (
            <Link2 size={14} aria-hidden="true" />
          )}
          {connection?.channel?.disconnectPending
            ? 'Réessayer la déconnexion'
            : connection?.channel
              ? 'Déconnecter la chaîne'
              : 'Connecter ma chaîne YouTube'}
        </button>
      )}
      {message && <p role="status">{message}</p>}
    </div>
  );
}
