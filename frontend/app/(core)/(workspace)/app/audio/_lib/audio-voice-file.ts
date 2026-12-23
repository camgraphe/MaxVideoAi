/** Reject obvious input mistakes locally. Only the server can qualify the owned bytes for a quote. */
export async function checkVoiceRecording(file: File, signal: AbortSignal, legacy = false): Promise<boolean> {
  if (signal.aborted || file.size > 10 * 1024 * 1024 || !/\.(mp3|wav)$/i.test(file.name)) return false;
  const url = URL.createObjectURL(file);
  try {
    return await new Promise<boolean>(resolve => {
      const audio = new Audio();
      const cancel = () => finish(false);
      const timeout = setTimeout(cancel, 8000);
      const finish = (ok: boolean) => {
        clearTimeout(timeout);
        signal.removeEventListener('abort', cancel);
        audio.onloadedmetadata = null;
        audio.onerror = null;
        audio.removeAttribute('src');
        audio.load();
        resolve(ok);
      };
      signal.addEventListener('abort', cancel, {once:true});
      audio.preload = 'metadata';
      audio.onloadedmetadata = () => finish(Number.isFinite(audio.duration) && audio.duration >= (legacy ? 0.001 : 2) && audio.duration <= 30);
      audio.onerror = cancel;
      audio.src = url;
    });
  } finally { URL.revokeObjectURL(url); }
}
