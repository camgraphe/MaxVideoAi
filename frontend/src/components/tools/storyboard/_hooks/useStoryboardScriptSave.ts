'use client';
import { useState } from 'react';
import { authFetch } from '@/lib/authFetch';
import { storyboardScriptSchema, type StoryboardScript } from '@/lib/storyboard-script';
import type { CaptureStoryboardAccountRequest } from './useStoryboardAccountScope';

type Entry = { version: number; saved?: string; state: 'busy' | 'done' | 'error' | 'conflict'; advancing?: boolean };

/** A slow response can only mark the exact version and copy sent by this account as saved. */
export function useStoryboardScriptSave(capture: CaptureStoryboardAccountRequest, job: string | null, version: number, stored?: StoryboardScript) {
  const [results, setResults] = useState<Map<string, Entry>>(() => new Map());
  const previous = job ? results.get(job) : undefined;
  const entry = previous && previous.version >= version ? previous : undefined;
  // Database jsonb can reorder keys. Compare the parsed public fields to mark
  // a reopened board clean and avoid writing a revision just to export.
  function matches(script: StoryboardScript) {
    if (!job) return false;
    const known = entry?.saved ?? (stored && serialize(stored));
    return Boolean(known && known === serialize(script));
  }
  async function save(script: StoryboardScript, intent?: 'next-board'): Promise<boolean> {
    if (!job || entry?.state === 'busy' || entry?.state === 'conflict') return false;
    if (matches(script)) return true;
    const req = capture();
    if (!req) return false;
    const id = job;
    const expected = Math.max(entry?.version ?? 0, version);
    function update(value: Entry) {
      if (!req?.isCurrent()) return;
      setResults(last => new Map(last).set(id, value));
    }
    update({ state: 'busy', version: expected, saved: entry?.saved, advancing: intent === 'next-board' });
    try {
      const response = await authFetch('/api/tools/storyboard/script', {
        method: 'PUT', headers: { Authorization: 'Bearer ' + req.accessToken, 'Content-Type': 'application/json' },
        signal: req.signal, body: JSON.stringify({ jobId: id, version: expected, script }),
      });
      if (response.status === 409) { update({ state: 'conflict', version: expected, saved: entry?.saved }); return false; }
      if (!response.ok || (await response.json()).version !== expected + 1) throw new Error('Save failed.');
      update({ state: 'done', version: expected + 1, saved: serialize(script) });
      return req.isCurrent();
    } catch { update({ state: 'error', version: expected, saved: entry?.saved }); return false; }
  }
  return { entry, save, matches };
}

function serialize(script: StoryboardScript) {
  const parsed = storyboardScriptSchema.safeParse(script);
  return parsed.success ? JSON.stringify(parsed.data) : undefined;
}
