import { clampShare } from './seek-curve';

const HALF_TURN = 180;

type RingTurns = { readonly right: number; readonly left: number };

/**
 * How far to turn the two halves of a progress ring, in degrees. The right
 * half fills first, clockwise from the top; the left half finishes it.
 */
export function ringTurnsFor(share: number): RingTurns {
  const turned = clampShare(share) * HALF_TURN * 2;
  return { right: Math.min(HALF_TURN, turned), left: Math.max(0, turned - HALF_TURN) };
}
