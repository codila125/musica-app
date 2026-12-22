import { rimAngleFor, rimPointAt, rimRadius } from '@/shared/layout/horizon';

/** A stretch of a true circle, centred on its highest point, that a song's length is laid along. */
export type SeekCurve = {
  readonly radius: number;
  /** Angle from the top of the curve to either end. */
  readonly halfAngle: number;
  /** Sideways distance from the top of the curve to either end. */
  readonly halfWidth: number;
  /** How far below its top the curve ends. */
  readonly drop: number;
};

type SeekCurveInput = {
  /** Width of the window the record's rim spans. */
  readonly width: number;
  /** Gap between the rim and the curve. */
  readonly lift: number;
  readonly halfWidth: number;
};

export function seekCurveFor({ width, lift, halfWidth }: SeekCurveInput): SeekCurve {
  const radius = rimRadius(width) + lift;
  const halfAngle = rimAngleFor(halfWidth, radius);
  return { radius, halfAngle, halfWidth, drop: rimPointAt(halfAngle, radius).drop };
}

export function clampShare(share: number): number {
  'worklet';
  return Math.max(0, Math.min(1, share));
}

/** The angle on the curve after `share` of the song, from 0 to 1. */
export function seekAngleAt(share: number, curve: SeekCurve): number {
  'worklet';
  return (clampShare(share) * 2 - 1) * curve.halfAngle;
}

/** The share of the song at a sideways distance from the top of the curve. */
export function seekShareAt(offset: number, curve: SeekCurve): number {
  return clampShare((rimAngleFor(offset, curve.radius) / curve.halfAngle + 1) / 2);
}

type CurvePoint = { readonly offset: number; readonly drop: number };

/** Whether a touch is close enough to the curve to mean it. */
export function isNearCurve(
  { offset, drop }: CurvePoint,
  curve: SeekCurve,
  reach: number,
): boolean {
  if (Math.abs(offset) > curve.halfWidth + reach) return false;
  const nearestOffset = Math.max(-curve.halfWidth, Math.min(curve.halfWidth, offset));
  const curveDrop = rimPointAt(rimAngleFor(nearestOffset, curve.radius), curve.radius).drop;
  return Math.abs(drop - curveDrop) <= reach;
}

/** The share of a song that has played; 0 while its length is unknown. */
export function playedShare(currentTime: number, duration: number): number {
  return duration > 0 ? clampShare(currentTime / duration) : 0;
}

type SeekStep = {
  readonly currentTime: number;
  readonly duration: number;
  readonly step: number;
};

/** Where a step forwards or back lands, kept inside the song. */
export function steppedTime({ currentTime, duration, step }: SeekStep): number {
  return Math.max(0, Math.min(duration, currentTime + step));
}
