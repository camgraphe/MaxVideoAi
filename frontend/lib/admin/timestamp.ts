type StampStyle = 'full-year' | 'short-year' | 'day' | 'day-offset';

/**
 * French CLDR versions disagree on the connector between day and time.
 * Formatting the two parts independently keeps WebKit and the server in sync.
 */
export function adminTimestamp(timeZone: string, style: StampStyle = 'full-year') {
  const date = new Intl.DateTimeFormat('fr-FR', {
    timeZone,
    day: style === 'short-year' ? '2-digit' : 'numeric',
    month: 'short',
    year: style === 'full-year' ? 'numeric' : style === 'short-year' ? '2-digit' : undefined,
  });
  const time = new Intl.DateTimeFormat('fr-FR', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZoneName: style === 'day-offset' ? 'shortOffset' : undefined,
  });

  return {
    format(value: Date | number) {
      return `${date.format(value)}, ${time.format(value)}`;
    },
  };
}
