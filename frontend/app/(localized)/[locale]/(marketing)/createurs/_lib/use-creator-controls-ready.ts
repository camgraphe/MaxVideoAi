'use client';

import { useSyncExternalStore } from 'react';

const subscribe = () => () => {};
const clientSnapshot = () => true;
const serverSnapshot = () => false;

// Keep native links usable while controls that require React wait for their event handlers.
export function useCreatorControlsReady() {
  return useSyncExternalStore(subscribe, clientSnapshot, serverSnapshot);
}
