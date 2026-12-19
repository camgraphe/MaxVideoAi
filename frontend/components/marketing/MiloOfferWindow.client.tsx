'use client';

import { useEffect, useState, type ReactNode } from 'react';

type Props = { endsAt: string; children: ReactNode; fallback: ReactNode };

// The public pages are cached. Expire the dated offer even for an open tab
// or a restored page. A client clock can only withdraw a server-approved offer.
export function MiloOfferWindow({ endsAt, children, fallback }: Props) {
  const [expired, setExpired] = useState(false);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    function checkEnd() {
      clearTimeout(timer);
      const remaining = Date.parse(endsAt) - Date.now();
      if (!(remaining > 0)) {
        setExpired(true);
        return;
      }
      // A 30-day campaign can exceed the browser's signed 32-bit timer.
      timer = setTimeout(checkEnd, Math.min(remaining, 2_147_483_647));
    }
    checkEnd();
    window.addEventListener('pageshow', checkEnd);
    document.addEventListener('visibilitychange', checkEnd);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('pageshow', checkEnd);
      document.removeEventListener('visibilitychange', checkEnd);
    };
  }, [endsAt]);
  return expired ? fallback : children;
}
