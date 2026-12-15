// PostgreSQL retains microseconds. A Date round-trip can skip rows that share a millisecond.
type Position = { at: string; id: string; back: boolean };
export function readPosition(encoded?: string): Position | null {
  if (!encoded || encoded.length > 512) return null;
  try {
    const value = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    if (typeof value?.at !== 'string' || typeof value.id !== 'string' || typeof value.back !== 'boolean'
      || !/^[1-9]\d{0,18}$/.test(value.id) || BigInt(value.id) > BigInt('9223372036854775807')
      || !/^[1-9]\d{3}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{6}Z$/.test(value.at)
      || new Date(value.at).toISOString() !== value.at.slice(0, 23) + 'Z') return null;
    return value;
  } catch {
    return null;
  }
}

export function position(row: {id:string; stamp:string} | undefined, back: boolean) {
  return row ? Buffer.from(JSON.stringify({ at: row.stamp, id: String(row.id), back })).toString('base64url') : null;
}
