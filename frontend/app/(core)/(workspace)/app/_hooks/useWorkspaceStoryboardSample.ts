import { useEffect, useLayoutEffect, useRef, type Dispatch, type SetStateAction } from 'react';
import { pendingStoryboardSample } from '../_lib/workspace-storyboard-reference-identity';
import type { EngineInputField, EngineInputSchema } from '@/types/engines';
import type { ReferenceAsset } from '../_lib/workspace-assets';

type Assets = Record<string, (ReferenceAsset | null)[]>;
type Props = {
  accountScope?: string | null;
  inputAssets: Assets;
  setInputAssets: Dispatch<SetStateAction<Assets>>;
  inputSchema?: EngineInputSchema | null;
  valid: () => boolean;
  locale?: string;
  handleAssetAdd: (field: EngineInputField, file: File, slot: number, size: { width: number; height: number }) => boolean | void;
};

/**
 * A guest can inspect the published example in Create without any upload.
 * Once signed in, put the original still through the usual measured upload
 * before it can be used. Never use a caller URL or a job marker as authority.
 */
export function useWorkspaceStoryboardSample({ accountScope, inputAssets, setInputAssets, inputSchema,
  valid, handleAssetAdd, locale }: Props) {
  const handlers = useRef({ handleAssetAdd, locale });
  useLayoutEffect(() => { handlers.current = { handleAssetAdd, locale }; });
  const active = Boolean(accountScope && accountScope !== 'anon' && accountScope !== 'public');
  useLayoutEffect(() => {
    if (!active || !valid()) return;
    for (const [fieldId, entries] of Object.entries(inputAssets)) {
      entries.forEach((asset, index) => {
        if (asset?.status !== 'ready' || !pendingStoryboardSample(asset)) return;
        setInputAssets(previous => replace(previous, fieldId, index, asset, { ...asset, status: 'uploading' }));
      });
    }
  }, [active, inputAssets, setInputAssets, valid]);

  useEffect(() => {
    if (!active || !valid() || !inputSchema) return;
    const controller = new AbortController();
    const fields = [...(inputSchema.required ?? []), ...(inputSchema.optional ?? [])];
    for (const [fieldId, entries] of Object.entries(inputAssets)) {
      const field = fields.find(entry => entry.type === 'image' && entry.id === fieldId);
      if (!field) continue;
      entries.forEach((asset, index) => {
        if (asset?.status !== 'uploading') return;
        const sheet = pendingStoryboardSample(asset);
        if (!sheet) return;
        const current = () => valid() && !controller.signal.aborted;
        const prepare = async () => {
          const response = await fetch(sheet.src, { mode: 'same-origin', redirect: 'error', signal: controller.signal });
          if (!response.ok) throw new Error('Sample unavailable');
          const body = await response.blob();
          if (!body.size || body.size > 2_000_000 || body.type !== 'image/webp') throw new Error('Invalid sample');
          if (!current()) return;
          const file = new File([body], 'high-tide.webp', { type: 'image/webp' });
          if (!handlers.current.handleAssetAdd(field, file, index, { width: sheet.width, height: sheet.height })) {
            throw new Error('Sample could not be added');
          }
        };
        void prepare().catch(() => {
          if (!current()) return;
          const language = handlers.current.locale;
          const error = language === 'fr' ? 'Exemple indisponible. Remplace la référence.' :
            language === 'es' ? 'Ejemplo no disponible. Reemplaza la referencia.' : 'Example unavailable. Replace the reference.';
          setInputAssets(previous => valid() ? replace(previous, fieldId, index, asset, { ...asset, status: 'error', error }) : previous);
        });
      });
    }
    return () => controller.abort();
  }, [active, inputAssets, setInputAssets, inputSchema, valid]);
}

function replace(state: Assets, id: string, index: number, asset: ReferenceAsset, next: ReferenceAsset) {
  if (state[id]?.[index] !== asset) return state;
  const entries = [...state[id]];
  entries[index] = next;
  return { ...state, [id]: entries };
}
