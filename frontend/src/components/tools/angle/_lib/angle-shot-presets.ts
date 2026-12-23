import type { AngleToolNumericParams } from '@/types/tools-angle';
import { toSignedRotation } from '@/lib/tools-angle';
import type { AngleOrbitViewId } from '../landing/angle-orbit-state';

// Suggested camera positions. The four local illustrations are never generation inputs.
export const ANGLE_SHOTS = {
  front: { rotation: 0, tilt: 0, zoom: 0 },
  threeQuarter: { rotation: 45, tilt: 0, zoom: 1.2 },
  profile: { rotation: 315, tilt: 0, zoom: 1.2 },
  elevated: { rotation: 25, tilt: 15, zoom: 0.6 },
} as const satisfies Record<AngleOrbitViewId, AngleToolNumericParams>;

export function angleExample(params: AngleToolNumericParams): AngleOrbitViewId {
  if (params.tilt >= 10) return 'elevated';
  const rotation = toSignedRotation(params.rotation);
  if (Math.abs(rotation) < 20) return 'front';
  return rotation > 0 ? 'threeQuarter' : 'profile';
}

export function sameAngle(params: AngleToolNumericParams, shot: AngleOrbitViewId) {
  const view = ANGLE_SHOTS[shot];
  return params.rotation === view.rotation && params.tilt === view.tilt && params.zoom === view.zoom;
}
