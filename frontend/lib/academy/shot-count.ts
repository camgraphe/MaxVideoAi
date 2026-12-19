// Work in tenths of a second so an exact cut such as (0.4 - 0.1) / 0.1
// never rounds up to four shots. No assumptions about the model or its price.
export function planShots(target: string, covered: string, usable: string) {
  function ticks(value: string) {
    const input = value.trim().replace(',', '.');
    if (!/^(?:\d+(?:\.\d)?|\.\d)$/.test(input)) return NaN;
    const time = Math.round(Number(input) * 10);
    return Number.isSafeInteger(time) ? time : NaN;
  }
  const total = ticks(target);
  const used = ticks(covered);
  const perShot = ticks(usable);
  if (!(total > 0 && used >= 0 && perShot > 0)) return null;
  const left = Math.max(0, total - used);
  return { seconds: left / 10, count: Math.ceil(left / perShot), fraction: 1 - left / total };
}
