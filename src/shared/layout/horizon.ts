/** How the record's rim curves: its radius for every unit of width it spans. */
const RIM_RADIUS_RATIO = 1.362;

export type RimPoint = {
  /** Sideways distance from the top of the curve. */
  readonly offset: number;
  /** How far the rim has fallen away from the top of the curve. */
  readonly drop: number;
  readonly angle: number;
};

export function rimRadius(span: number): number {
  return span * RIM_RADIUS_RATIO;
}

/** The point on a circle at `angle` radians from its top. */
export function rimPointAt(angle: number, radius: number): RimPoint {
  'worklet';
  return { offset: Math.sin(angle) * radius, drop: radius - Math.cos(angle) * radius, angle };
}

export function rimAngleFor(offset: number, radius: number): number {
  'worklet';
  return Math.asin(Math.max(-1, Math.min(1, offset / radius)));
}
