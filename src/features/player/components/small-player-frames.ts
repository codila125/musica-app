import { type Dock, MINI_PLAYER_HEIGHT } from '@/shared/layout/dock';
import {
  PLAYER_PANEL_GAP,
  PLAYER_PANEL_WIDTH,
  type WindowSize,
} from '@/shared/layout/window-layout';
import { PAGE_MARGIN } from '@/shared/theme';

import type { CoverFrame } from './player-layout';

export const MINI_COVER_SIZE = 42;
/** From the pill's left edge to the progress ring. */
export const MINI_PADDING = 7;
const MAX_MINI_WIDTH = 560;
const GAP_ABOVE_NAV = 22;

export const PANEL_PADDING = 22;
export const PANEL_DISC_SIZE = 252;
export const PANEL_DISC_TOP = 22;
export const PANEL_LABEL_RATIO = 0.36;
const PANEL_TOP_GAP = 6;

export type MiniPlayerFrame = {
  readonly left: number;
  readonly bottom: number;
  readonly width: number;
};

export function miniPlayerFrame(window: WindowSize, dock: Dock): MiniPlayerFrame {
  const room = window.width - dock.left - dock.right - PAGE_MARGIN * 2;
  return {
    left: dock.left + PAGE_MARGIN,
    bottom: dock.nav + GAP_ABOVE_NAV,
    width: Math.min(MAX_MINI_WIDTH, room),
  };
}

export function miniCoverFrame(window: WindowSize, dock: Dock): CoverFrame {
  const { left, bottom } = miniPlayerFrame(window, dock);
  const inset = (MINI_PLAYER_HEIGHT - MINI_COVER_SIZE) / 2;
  return {
    left: left + inset,
    top: window.height - bottom - MINI_PLAYER_HEIGHT + inset,
    size: MINI_COVER_SIZE,
    radius: MINI_COVER_SIZE / 2,
  };
}

/** The always-open player of large screens, measured from the window's edges. */
export function playerPanelTop(topInset: number): number {
  return topInset + PANEL_TOP_GAP;
}

/** The cover on the label of the panel's record. */
export function panelCoverFrame(window: WindowSize, topInset: number): CoverFrame {
  const size = PANEL_DISC_SIZE * PANEL_LABEL_RATIO;
  const panelLeft = window.width - PLAYER_PANEL_GAP - PLAYER_PANEL_WIDTH;
  return {
    left: panelLeft + (PLAYER_PANEL_WIDTH - size) / 2,
    top: playerPanelTop(topInset) + PANEL_DISC_TOP + (PANEL_DISC_SIZE - size) / 2,
    size,
    radius: size / 2,
  };
}
