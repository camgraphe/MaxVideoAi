/**
 * The 18 Dec ModelArk examples show the same price for 2–4s input and
 * 5s output at every 2.6 resolution. The 2.6 floor beyond those examples
 * follows the 2.5 convention. It fixes a retail quote before submission.
 * Accounting prefers actual completion_tokens over this estimate.
 * https://console.byteplus.com/ark/region%3Aap-southeast-1/docs/model-pricing
 */
export function seedance26IncludedInputSeconds(outputSeconds: number): number {
  return Math.ceil(outputSeconds * 2 / 3);
}
