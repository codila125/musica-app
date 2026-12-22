export type WindowSize = { readonly width: number; readonly height: number };

export type WindowClass = 'phone' | 'medium' | 'large';

export type WindowLayout = {
  readonly windowClass: WindowClass;
  readonly albumColumns: number;
  readonly trackColumns: number;
  /** Space taken by the record when it stands on its side at the left. */
  readonly railWidth: number;
  /** Width of the always-open player, including its gaps; 0 when there is none. */
  readonly playerPanelWidth: number;
};

const MEDIUM_MIN_WIDTH = 600;
const LARGE_MIN_WIDTH = 1000;

/** Where the rim of the sideways record peaks, measured from the left edge. */
export const RAIL_PEAK = 96;
const RAIL_WIDTH = RAIL_PEAK + 24;
export const PLAYER_PANEL_WIDTH = 330;
export const PLAYER_PANEL_GAP = 16;

const LAYOUTS: Readonly<Record<WindowClass, WindowLayout>> = {
  phone: {
    windowClass: 'phone',
    albumColumns: 2,
    trackColumns: 1,
    railWidth: 0,
    playerPanelWidth: 0,
  },
  medium: {
    windowClass: 'medium',
    albumColumns: 3,
    trackColumns: 1,
    railWidth: RAIL_WIDTH,
    playerPanelWidth: 0,
  },
  large: {
    windowClass: 'large',
    albumColumns: 4,
    trackColumns: 2,
    railWidth: RAIL_WIDTH,
    playerPanelWidth: PLAYER_PANEL_WIDTH + PLAYER_PANEL_GAP,
  },
};

export function windowLayoutFor({ width }: Pick<WindowSize, 'width'>): WindowLayout {
  if (width >= LARGE_MIN_WIDTH) return LAYOUTS.large;
  return width >= MEDIUM_MIN_WIDTH ? LAYOUTS.medium : LAYOUTS.phone;
}
