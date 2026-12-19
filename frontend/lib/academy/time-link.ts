// Match the whole seconds shown by the chapter clock. In-page clicks retain sub-second precision.
export function chapterLink(time: number) {
  return '?t=' + Math.floor(time) + '#watch';
}

export function chapterTime(search: string | URLSearchParams, duration = Infinity) {
  const values = (typeof search === 'string' ? new URLSearchParams(search) : search).getAll('t');
  if (values.length !== 1 || !/^(?:0|[1-9]\d{0,6})$/.test(values[0])) return null;
  const seconds = Number(values[0]);
  return seconds < duration ? seconds : null;
}
