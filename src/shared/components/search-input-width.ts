import { ControlButtonSize, Spacing } from '@/shared/theme';

const SEARCH_INPUT_MIN_WIDTH = 120;

/** Whole points only: Compose size modifiers crash on fractional values. */
export function searchInputWidthFor(windowWidth: number): number {
  const available = windowWidth - Spacing.four * 2 - ControlButtonSize * 2 - Spacing.two * 2;
  return Math.floor(Math.max(SEARCH_INPUT_MIN_WIDTH, available));
}
