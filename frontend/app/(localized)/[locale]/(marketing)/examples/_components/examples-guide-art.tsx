/** Three small shot diagrams for the directing, reference and pricing notes. */
export function ExamplesGuideArt({ index }: { index: number }) {
  return (
    <svg viewBox="0 0 106 48" width="106" height="48" aria-hidden="true" fill="none" stroke="currentColor"
      strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round">
      {index === 0 ? (
        <>
          <path d="M5 15V6h13m70 0h13v9m0 18v9H88m-70 0H5v-9" />
          <circle cx="66" cy="17" r="6.5" fill="#ca7146" stroke="none" />
          <path d="m13 34 19-17 19 17m-11 0 16-10 15 10m-9 0 16-14 15 14" />
          <path d="M13 34h80" />
        </>
      ) : index === 1 ? (
        <>
          <rect x="4" y="9" width="37" height="30" rx="1" />
          <rect x="65" y="9" width="37" height="30" rx="1" />
          <path d="M4 32l9-8 9 8 8-7 11 10m24 0 15-13 9 9 6-5 7 6M46 24h14m-5-5 5 5-5 5" />
          <circle cx="25" cy="18" r="4" fill="#ca7146" stroke="none" />
          <circle cx="89" cy="17" r="4" fill="#ca7146" stroke="none" />
        </>
      ) : (
        <>
          <path d="M5 14h96M5 34h96M5 11v6m12-6v6m12-6v6m12-6v6m12-6v6m12-6v6m12-6v6m12-6v6m12-6v6" />
          <path d="M5 34h68" stroke="#ca7146" strokeWidth="4" />
          <path d="M67 5h12v10l-6 7-6-7z" fill="#ca7146" stroke="none" />
          <path d="M73 25v15M5 30v8m96-8v8" />
        </>
      )}
    </svg>
  );
}
