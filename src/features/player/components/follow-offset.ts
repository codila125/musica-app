/** Keeps the line being sung a little above the middle, with more to come than has been. */
const FOLLOW_SHARE = 0.38;

/** How far to scroll so a line at `centre` sits where the eye rests. */
export function followOffset(centre: number, viewportHeight: number): number {
  return Math.max(0, centre - viewportHeight * FOLLOW_SHARE);
}
