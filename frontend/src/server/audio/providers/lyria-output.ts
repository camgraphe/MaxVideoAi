function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

/** Parse both Interactions revisions. Never return user input or an unfinished turn. */
export function extractLyriaAudioDataUrl(raw: unknown): string | null {
  const record = asRecord(raw);
  if (record?.status && record.status !== 'completed') return null;
  const outputs = Array.isArray(record?.steps) ? record.steps.flatMap(step => {
    const item = asRecord(step);
    return item?.type === 'model_output' && Array.isArray(item.content) ? item.content : [];
  }) : Array.isArray(record?.outputs) ? record.outputs : [];
  for (const output of outputs) {
    const item = asRecord(output);
    if (!item || item.type !== 'audio') continue;
    const data = typeof item.data === 'string' && item.data.trim() ? item.data.trim() : null;
    if (!data) continue;
    if (data.startsWith('data:audio/')) return data;
    const mime =
      (typeof item.mime_type === 'string' && item.mime_type.trim()) ||
      (typeof item.mimeType === 'string' && item.mimeType.trim()) ||
      'audio/mpeg';
    return `data:${mime};base64,${data}`;
  }
  return null;
}
