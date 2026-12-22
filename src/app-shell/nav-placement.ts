import { type RimPoint, rimAngleFor, rimPointAt } from '@/shared/layout/horizon';

const BOTTOM_STEP = { most: 101, sides: 96 } as const;
const RAIL_STEP = { most: 116, share: 0.14 } as const;

/** Distance between neighbouring tabs along the bottom of a phone. */
export function bottomTabStep(width: number, tabCount: number): number {
  return Math.min(BOTTOM_STEP.most, (width - BOTTOM_STEP.sides) / (tabCount - 1));
}

/** Distance between neighbouring tabs down the side of a wide screen. */
export function railTabStep(height: number): number {
  return Math.min(RAIL_STEP.most, height * RAIL_STEP.share);
}

type TabRimInput = {
  readonly index: number;
  readonly tabCount: number;
  readonly step: number;
  readonly radius: number;
};

/** Where a tab sits on the rim, counted from the middle of the record. */
export function tabRimPoint({ index, tabCount, step, radius }: TabRimInput): RimPoint {
  const offset = (index - (tabCount - 1) / 2) * step;
  return rimPointAt(rimAngleFor(offset, radius), radius);
}
