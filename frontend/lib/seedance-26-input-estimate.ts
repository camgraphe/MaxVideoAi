/**
 * Candidate for the 261215 trials only. The 18 Dec ModelArk pricing examples
 * show a 2–4s input plateau for 5s output at every 2.6 resolution. The full
 * floor table is not published. Validate against completion_tokens for short
 * inputs at other durations before enabling these modes outside the trial.
 * https://ai.byteplus.com/ark/region%3Aap-southeast-1/docs/model-pricing
 */
export function seedance26IncludedInputSeconds(outputSeconds: number): number {
  return Math.ceil(outputSeconds * 2 / 3);
}
