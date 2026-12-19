import type { AcademyTopic } from '@/lib/academy/catalog';

type SymbolName = AcademyTopic | 'book' | 'overview';

// A folded page, a frame and a cut share the same 24-unit drawing grid.
const inks = {
  book: '#a35b2b', overview: '#9e592e', start: '#bd601f', image: '#358370', video: '#476da0',
  edit: '#9860a2', character: '#b75857', audio: '#258189', studio: '#7963af', connect: '#497ca6', account: '#788036',
};

function drawing(name: SymbolName) {
  switch (name) {
    case 'book': return <>
      <path d="M12 6.6C8.5 4 5 4.1 2 4.4v14c3-.3 6.5-.3 10 2.3 3.5-2.6 7-2.6 10-2.3v-14c-3-.3-6.5-.4-10 2.2Z" />
      <path d="M12 6.6v14.1M5 8.6l4 1M5 12l4 1" />
      <path d="M15.5 9.3v5.5l4-3.5z" fill="currentColor" strokeWidth="1" />
    </>;
    case 'overview': return <>
      <rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/>
      <rect x="3" y="16" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/>
    </>;
    case 'start': return <>
      <path d="M2 9.5 22 3l-6.2 18-5-7.3L2 9.5Z" fill="currentColor" fillOpacity=".14" />
      <path d="m22 3-11.2 10.7M7.5 16l-3 3M10 19l-1.6 1.6" />
    </>;
    case 'image': return <>
      <path d="m6 5 12-2a2 2 0 0 1 2.3 1.7L21.5 14" />
      <rect x="2.5" y="7.5" width="16.5" height="13" rx="2.3" />
      <path d="m3 18 4.5-4 3.4 2.5 4.2-5 3.9 5V19l-1 1H4Z" fill="currentColor" fillOpacity=".17" />
      <circle cx="7" cy="11.5" r="1" fill="currentColor" stroke="none"/>
    </>;
    case 'video': return <>
      <rect x="2" y="5" width="20" height="14" rx="3" />
      <path d="m10 8.8 5 3.2-5 3.2Z" fill="currentColor" strokeWidth="1.3"/>
      <path d="M5 8v1m0 2.5v1m0 2.5v1m14-8v1m0 2.5v1m0 2.5v1" />
    </>;
    case 'edit': return <>
      <path d="M9 6H4a1 1 0 0 0-1 1v3h6m6-4h5a1 1 0 0 1 1 1v3h-6M9 14H3v3a1 1 0 0 0 1 1h5m6-4h3v4h-3M12 5v16" />
      <path d="m9.5 3 2.5 3 2.5-3Z" fill="currentColor"/>
    </>;
    case 'character': return <>
      <path d="M3 8V5a2 2 0 0 1 2-2h3m8 0h3a2 2 0 0 1 2 2v3M3 16v3a2 2 0 0 0 2 2h3m8 0h3a2 2 0 0 0 2-2v-3"/>
      <circle cx="12" cy="9.5" r="3.3" fill="currentColor" fillOpacity=".14"/><path d="M6.5 18c1.8-4.8 9.2-4.8 11 0"/>
    </>;
    case 'audio': return <path strokeWidth="2" d="M2.5 11v3m3.8-7v10m3.8-14v18m3.8-12v7m3.8-10v12m3.8-8v3"/>;
    case 'studio': return <>
      <path d="M13 3H7a4 4 0 0 0-4 4v14l5-4h8a4 4 0 0 0 4-4v-2" />
      <path d="M7 12V8l3 3 3-3v4" strokeWidth="2"/>
      <path d="M18 1.5 19.3 5l3.2 1.2-3.2 1.2L18 11l-1.3-3.6-3.2-1.2L16.7 5Z" fill="currentColor" strokeWidth="1"/>
    </>;
    case 'connect': return <>
      <rect x="2" y="4" width="7.5" height="7.5" rx="2"/>
      <rect x="14.5" y="12.5" width="7.5" height="7.5" rx="2" fill="currentColor" fillOpacity=".17"/>
      <path d="M13 7h3a2 2 0 0 1 2 2M11 17H8a2 2 0 0 1-2-2"/>
    </>;
    case 'account': return <>
      <path d="m4 7 11-4a2 2 0 0 1 2.6 1.8V7M20 11V9a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h13a2 2 0 0 0 2-2v-2" />
      <path d="M22 11h-5a2.5 2.5 0 1 0 0 5h5Z" fill="currentColor" fillOpacity=".17"/><circle cx="17.5" cy="13.5" r=".45" />
    </>;
  }
}

export function GuideMark({ name }: { name: SymbolName }) {
  return (
    <svg aria-hidden="true" className="guide-mark" data-mark={name} width="24" height="24" viewBox="0 0 24 24"
      style={{ color: inks[name] }} stroke="currentColor" fill="none" strokeWidth="1.65" strokeLinejoin="round" strokeLinecap="round">
      {drawing(name)}
    </svg>
  );
}
