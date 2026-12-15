/** Keep the comma-separated format but never turn user-supplied cells into sheet formulas. */
export function adminCsvValue(value: unknown): string {
  if (value == null) return '';
  const text = String(value);
  const guarded = typeof value === 'string' && /^(?:\s*[=+@\-＝＋＠－]|[\t\r\n])/.test(text) ? "'" + text : text;
  return /[",\r\n]/.test(guarded) ? '"' + guarded.replaceAll('"', '""') + '"' : guarded;
}
