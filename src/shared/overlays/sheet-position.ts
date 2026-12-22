import type { WindowSize } from '@/shared/layout/window-layout';

/** A point on the screen, such as where a three-dot button was pressed. */
export type SheetAnchor = { readonly x: number; readonly y: number };

type CardPosition = {
  readonly position: 'absolute';
  readonly width: number;
  readonly left: number;
  readonly top: number;
};

export const ANCHORED_CARD_WIDTH = 320;
const EDGE_GAP = 16;

type CardPlacement = {
  readonly anchor: SheetAnchor;
  readonly window: WindowSize;
  readonly cardHeight: number;
};

/** Puts a card to the left of its anchor, moved as needed to stay on the screen. */
export function sheetCardPosition({ anchor, window, cardHeight }: CardPlacement): CardPosition {
  const lowestTop = Math.max(EDGE_GAP, window.height - cardHeight - EDGE_GAP);
  return {
    position: 'absolute',
    width: ANCHORED_CARD_WIDTH,
    left: Math.max(EDGE_GAP, anchor.x - ANCHORED_CARD_WIDTH),
    top: Math.min(Math.max(EDGE_GAP, anchor.y), lowestTop),
  };
}
