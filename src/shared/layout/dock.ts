import { type Context, createContext, useContext } from 'react';

import type { WindowLayout } from './window-layout';

/** Room the nav and player take from each edge of a screen. */
export type Dock = {
  readonly left: number;
  readonly right: number;
  /** Height of the nav, up to the top of the record's rim. */
  readonly nav: number;
  /** Extra height of the mini player above the nav; 0 when nothing is playing. */
  readonly player: number;
};

export const MINI_PLAYER_HEIGHT = 66;
const MINI_PLAYER_GAP = 22;
/** From the top of the rim to the bottom of the nav labels at the screen's edges. */
const NAV_HEIGHT = 86;

type DockInput = {
  readonly layout: WindowLayout;
  readonly bottomInset: number;
  readonly hasPlayer: boolean;
};

export function dockFor({ layout, bottomInset, hasPlayer }: DockInput): Dock {
  const isPhone = layout.windowClass === 'phone';
  const hasMiniPlayer = hasPlayer && layout.windowClass !== 'large';
  return {
    left: layout.railWidth,
    right: hasPlayer ? layout.playerPanelWidth : 0,
    nav: isPhone ? NAV_HEIGHT + bottomInset : bottomInset,
    player: hasMiniPlayer ? MINI_PLAYER_HEIGHT + MINI_PLAYER_GAP : 0,
  };
}

export const DockContext: Context<Dock> = createContext<Dock>({
  left: 0,
  right: 0,
  nav: 0,
  player: 0,
});

export function useDock(): Dock {
  return useContext(DockContext);
}
