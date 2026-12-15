'use client';

import { createContext, useContext, type ReactNode } from 'react';
import type { GalleryModelOptions, TariffModelOptions } from '@/server/admin-model-options';

const GalleryOptions = createContext<GalleryModelOptions>([]);
const TariffOptions = createContext<TariffModelOptions>({});

export function GalleryModels({ options, children }: { options: GalleryModelOptions; children: ReactNode }) {
  return <GalleryOptions.Provider value={options}>{children}</GalleryOptions.Provider>;
}

export function TariffModels({ options, children }: { options: TariffModelOptions; children: ReactNode }) {
  return <TariffOptions.Provider value={options}>{children}</TariffOptions.Provider>;
}

export const useGalleryModels = () => useContext(GalleryOptions);
export const useTariffModels = () => useContext(TariffOptions);
