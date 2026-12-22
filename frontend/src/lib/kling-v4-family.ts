/** Only 4.0 and Flash accept multi-view subjects. */
export function isKlingV4SubjectEngineId(id: string | null | undefined): boolean {
  return ['kling-v4', 'kling-v4-flash'].includes(id?.trim().toLowerCase() ?? '');
}

/** Models sharing Kling V4's owned media and durable fal queue protocol. */
export function isKlingV4FalQueueEngineId(id: string | null | undefined): boolean {
  return isKlingV4SubjectEngineId(id) || id?.trim().toLowerCase() === 'kling-v4-5-preview';
}
