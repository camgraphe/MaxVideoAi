// Each source has its own deadline; one unavailable source never erases the other.
export async function boundedRead<T>(read: (signal: AbortSignal) => Promise<T>, timeoutMs: number): Promise<T | null> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      Promise.resolve().then(() => read(controller.signal)),
      new Promise<null>((resolve) => {
        timer = setTimeout(() => {
          controller.abort();
          resolve(null);
        }, timeoutMs);
      }),
    ]).catch(() => null);
  } finally {
    clearTimeout(timer);
  }
}

export async function readOverviewSources<TUsers, TFinance>(
  sources: {
    users: (signal: AbortSignal) => Promise<TUsers>;
    finance: (signal: AbortSignal) => Promise<TFinance>;
  },
  timeoutMs = 5000
) {
  const [users, finance] = await Promise.all([
    boundedRead(sources.users, timeoutMs),
    boundedRead(sources.finance, timeoutMs),
  ]);
  return { users, finance };
}
