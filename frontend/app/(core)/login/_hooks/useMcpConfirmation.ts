'use client';

import { useCallback, useEffect, useState } from 'react';

// Matches auth.email.max_frequency. Provider limits remain authoritative.
const RESEND_DELAY = 60;
export type McpConfirmation = 'pending' | 'failed';

export function useMcpConfirmation(email: string) {
  const [screen, setScreen] = useState<McpConfirmation | null>(null);
  const [delay, setDelay] = useState<{ address: string; until: number } | null>(null);
  const [remaining, setRemaining] = useState(0);

  const startDelay = () => {
    setDelay({ address: email.trim().toLowerCase(), until: Date.now() + RESEND_DELAY * 1000 });
    setRemaining(RESEND_DELAY);
  };

  useEffect(() => {
    if (!delay) return;
    const update = () => {
      const seconds = Math.max(0, Math.ceil((delay.until - Date.now()) / 1000));
      setRemaining(seconds);
      if (!seconds) setDelay(null);
    };
    const timer = window.setInterval(update, 1000);
    document.addEventListener('visibilitychange', update);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', update);
    };
  }, [delay]);

  const showFailedLink = useCallback(() => setScreen('failed'), []);
  return {
    screen, setScreen, startDelay, showFailedLink,
    seconds: delay?.address === email.trim().toLowerCase() ? remaining : 0,
  };
}
