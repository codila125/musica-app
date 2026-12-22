/** A part of a longer arrival: when it starts and how long it takes, in milliseconds. */
export type ArrivalStep = { readonly start: number; readonly duration: number };

/** How far a step has come, from 0 to 1, slowing down towards its end. */
export function arrivalShare(elapsedMs: number, { start, duration }: ArrivalStep): number {
  'worklet';
  const share = Math.max(0, Math.min(1, (elapsedMs - start) / duration));
  return 1 - (1 - share) ** 4;
}
