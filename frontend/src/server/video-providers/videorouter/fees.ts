// https://videorouter.sh/pricing — Nov 24 to Dec 1, 2026 signups, seven days per eligible account.
// The final account-level estimate determines eligibility before any purchase.
const thanksgivingStart = Date.parse('2026-11-24T00:00:00-08:00');
const thanksgivingEnd = Date.parse('2026-12-09T00:00:00-08:00');

export function quoteVideoRouterFee(subtotalMicros: number, maximumMicros: number, promoCheckAt?: number) {
  const standardMicros = Math.ceil(subtotalMicros * 1025 / 1000);
  const promotionalMicros = Math.ceil(subtotalMicros * 10125 / 10000);
  const conditional = standardMicros > maximumMicros && promotionalMicros <= maximumMicros && promoCheckAt !== undefined &&
    promoCheckAt >= thanksgivingStart && promoCheckAt < thanksgivingEnd;
  return { costMicros: conditional ? promotionalMicros : standardMicros, conditional };
}
