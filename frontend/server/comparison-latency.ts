import type { PublicBenchmarkLatencySnapshot } from './benchmark-lab-metrics';

// One public 30-day aggregate for every comparison in this process. Never retain
// an individual request, a quote, a gallery or a failed database read.
export function createComparisonLatencyReader(
  load: () => Promise<PublicBenchmarkLatencySnapshot>,
  now = Date.now,
) {
  let snapshot: PublicBenchmarkLatencySnapshot | undefined;
  let expiresAt = 0;
  let pending: Promise<PublicBenchmarkLatencySnapshot> | undefined;
  return function read() {
    if (snapshot && now() < expiresAt) return Promise.resolve(snapshot);
    if (!pending) {
      pending = load().then(result => {
        if (result.status === 'available') {
          snapshot = result;
          expiresAt = now() + 60_000;
        }
        return result;
      }).finally(() => { pending = undefined; });
    }
    return pending;
  };
}
