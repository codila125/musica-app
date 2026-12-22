import type { WindowSize } from '@/shared/layout/window-layout';
import { PAGE_MARGIN } from '@/shared/theme';

/** How a wide window splits between the record on its side and the form beside it. */
export type ConnectSplit = {
  /** Where the record's rim peaks, from the left edge. */
  readonly rimPeak: number;
  readonly sunSize: number;
  readonly formLeft: number;
  /** Includes the page margin on both sides. */
  readonly formWidth: number;
};

type SplitSize = { readonly rimPeak: number; readonly sunSize: number; readonly gap: number };

const MAX_FIELD_WIDTH = 460;
const RIGHT_MARGIN = 32;
const SMALL: SplitSize = { rimPeak: 150, sunSize: 150, gap: 34 };
const MEDIUM: SplitSize = { rimPeak: 190, sunSize: 200, gap: 34 };
const LARGE: SplitSize = { rimPeak: 320, sunSize: 280, gap: 130 };

function splitSizeFor(width: number): SplitSize {
  if (width >= 1000) return LARGE;
  return width > 750 ? MEDIUM : SMALL;
}

export function connectSplitFor({ width }: Pick<WindowSize, 'width'>): ConnectSplit {
  const { rimPeak, sunSize, gap } = splitSizeFor(width);
  const fieldLeft = rimPeak + sunSize / 2 + gap;
  const fieldWidth = Math.min(MAX_FIELD_WIDTH, width - fieldLeft - RIGHT_MARGIN);
  return {
    rimPeak,
    sunSize,
    formLeft: fieldLeft - PAGE_MARGIN,
    formWidth: fieldWidth + PAGE_MARGIN * 2,
  };
}
