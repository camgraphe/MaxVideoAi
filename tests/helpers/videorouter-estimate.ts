/** The fields returned by /v1/pricing/estimate for a pinned request with no adjusted or ignored inputs. */
export function acceptedVideoRouterQuoteCheck(hostModel: string, durationSec: number, resolution: string) {
  return {
    accepted: true,
    hosts: [{ id: hostModel, duration_secs: durationSec, resolution }],
    adjusted: {},
    ignored_fields: [],
    unverified: [],
    assumed_inputs: [],
  };
}
