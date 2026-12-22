import type { WindowSize } from '@/shared/layout/window-layout';

// The whole animation runs off one clock, so its parts can never drift apart. It stops once
// everything is in, and goes on when the app behind it is ready.
export const ENTERED_MS = 1450;
export const LAUNCH_MS = 2500;

type LaunchPlaces = {
  /** From the bottom of the screen up to the rim while the word is shown. */
  readonly rimHeight: number;
  /** How far the record then falls to become the nav. */
  readonly drop: number;
};

export type LaunchFrame = {
  readonly markOpacity: number;
  readonly markShift: number;
  readonly clothOpacity: number;
  /** The splash colour. By the time it goes the cloth covers it, so it does not show again. */
  readonly tileOpacity: number;
  readonly recordShift: number;
  /** In degrees. */
  readonly recordTurn: number;
  readonly recordOpacity: number;
  /** From the rim to the top of the sun, downwards. */
  readonly sunShift: number;
  readonly sunScale: number;
  readonly sunOpacity: number;
  readonly wordOpacity: number;
  readonly wordShift: number;
};

type LetterFrame = { readonly opacity: number; readonly shift: number };

const MARK_SINK = 40;
const SUN_HIDDEN = 40;
const SUN_RISE = 145;
const SUN_SINK = 180;
const SUN_SHRINK = 0.86;
const FIRST_TURN = -5;
const WORD_LIFT = 30;
const LETTER_LIFT = 14;
const LETTERS_START_MS = 600;
const LETTER_STEP_MS = 55;

const MOST_RIM_HEIGHT = 290;
const RIM_SHARE = { width: 0.64, height: 0.326 } as const;

function shareOf(ms: number, start: number, duration: number): number {
  return Math.max(0, Math.min(1, (ms - start) / duration));
}

function arriving(ms: number, start: number, duration: number): number {
  return 1 - (1 - shareOf(ms, start, duration)) ** 4;
}

function travelling(ms: number, start: number, duration: number): number {
  const share = shareOf(ms, start, duration);
  return share < 0.5 ? 4 * share ** 3 : 1 - (2 - 2 * share) ** 3 / 2;
}

/** Where everything is `ms` after the native splash goes. */
export function launchFrameAt(ms: number, { rimHeight, drop }: LaunchPlaces): LaunchFrame {
  const entering = arriving(ms, 0, 700);
  const rising = arriving(ms, 150, 1300);
  const leaving = travelling(ms, 1500, 750);
  const recordShift = (1 - entering) * rimHeight + leaving * drop;
  return {
    markOpacity: 1 - shareOf(ms, 0, 280),
    markShift: travelling(ms, 0, 400) * MARK_SINK,
    clothOpacity: shareOf(ms, 0, 250) - shareOf(ms, 1850, 420),
    tileOpacity: ms < 1800 ? 1 : 0,
    recordShift,
    recordTurn: (1 - arriving(ms, 150, 1300)) * FIRST_TURN,
    recordOpacity: 1 - shareOf(ms, 2250, 250),
    sunShift: recordShift + SUN_HIDDEN - rising * SUN_RISE + leaving * SUN_SINK,
    sunScale: 1 - leaving * SUN_SHRINK,
    sunOpacity: ms > 2100 ? 0 : 1,
    wordOpacity: ms < LETTERS_START_MS ? 0 : 1 - shareOf(ms, ENTERED_MS, 260),
    wordShift: -leaving * WORD_LIFT,
  };
}

export function letterFrameAt(ms: number, index: number): LetterFrame {
  const start = LETTERS_START_MS + index * LETTER_STEP_MS;
  return {
    opacity: arriving(ms, start, 420),
    shift: (1 - arriving(ms, start, 520)) * LETTER_LIFT,
  };
}

/** Keeps the record inside its picture, and the sun on it clear of the word on short screens. */
export function restingRimHeight({ width, height }: WindowSize): number {
  return Math.min(MOST_RIM_HEIGHT, width * RIM_SHARE.width, height * RIM_SHARE.height);
}
