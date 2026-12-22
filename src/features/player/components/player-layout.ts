import { rimRadius } from '@/shared/layout/horizon';
import type { WindowLayout, WindowSize } from '@/shared/layout/window-layout';

import { type SeekCurve, seekCurveFor } from './seek-curve';

export type PlayerPanel = 'lyrics' | 'queue' | null;

/** Where a square cover sits in the window. */
export type CoverFrame = {
  readonly left: number;
  readonly top: number;
  readonly size: number;
  readonly radius: number;
};

type Span = { readonly left: number; readonly top: number; readonly width: number };

export type PlayerLayout = {
  readonly headerTop: number;
  readonly headerPadding: number;
  readonly cover: CoverFrame;
  readonly title: Span & {
    readonly height: number;
    readonly isCompact: boolean;
    readonly lines: 1 | 2;
  };
  /** Room for the lyrics or the queue. */
  readonly panel: Span & { readonly height: number };
  /** Space between the panel's sides and the lyrics in it. */
  readonly panelPadding: number;
  readonly lyrics: { readonly fontSize: number; readonly gap: number };
  /** Where the record's rim peaks. */
  readonly horizonTop: number;
  readonly seek: SeekCurve & {
    readonly lift: number;
    readonly lineWidth: number;
    readonly sunRadius: number;
  };
  /** Measured down from the rim. */
  readonly times: { readonly top: number; readonly inset: number; readonly isCentred: boolean };
  readonly controls: Omit<Span, 'top'> & {
    readonly dropFromRim: number;
    readonly discSize: number;
  };
  readonly pillsBottom: number;
};

type PlayerLayoutInput = {
  readonly window: WindowSize;
  readonly insets: { readonly top: number; readonly bottom: number };
  readonly windowClass: WindowLayout['windowClass'];
  readonly panel: PlayerPanel;
};

export const HEADER_HEIGHT = 50;
/** A song's name and artist, one line each. */
export const TITLE_HEIGHT = 57;
const SECOND_LINE_HEIGHT = 33;
const MIN_COVER = 96;
const NARROW_WIDTH = 400;

const PHONE = {
  margin: 20,
  titleMargin: 37,
  pillsBottom: 34,
  /** Keeps the buttons as far above the system bar as the nav's labels are. */
  gapAboveSystemBar: 19,
  rimHeight: { cover: 288.5, panel: 200.5 },
  controlsDrop: { cover: 70, panel: 32 },
  discSize: 82,
  strip: { size: 52, radius: 10, height: 70 },
  sunClearance: 30,
  titleClearance: 40,
} as const;

const WIDE = {
  headerDrop: 4,
  margin: 36,
  tallMargin: 40,
  tallCover: 112,
  pillsBottom: 28,
  gapAboveSystemBar: 14,
  rimHeight: 244,
  controlsWidth: 400,
  controlsDrop: 42,
  discSize: 88,
  bodyGap: 8,
  titleGap: 18,
} as const;

/** Every size and place in the full player, for one window. */
export function playerLayoutFor(input: PlayerLayoutInput): PlayerLayout {
  return input.windowClass === 'phone' ? phoneLayout(input) : wideLayout(input);
}

export function isNarrow(width: number): boolean {
  return width < NARROW_WIDTH;
}

function phoneLayout({ window, insets, panel }: PlayerLayoutInput): PlayerLayout {
  const { width, height } = window;
  const pillsBottom = Math.max(PHONE.pillsBottom, insets.bottom + PHONE.gapAboveSystemBar);
  const raised = pillsBottom - PHONE.pillsBottom;
  const view = panel === null ? 'cover' : 'panel';
  const horizonTop = height - PHONE.rimHeight[view] - raised;
  const bodyTop = insets.top + HEADER_HEIGHT;
  const { strip, margin, titleMargin } = PHONE;
  const lift = 9;

  const coverTop = bodyTop + 8;
  const coverSize = Math.max(
    MIN_COVER,
    Math.min(width - titleMargin * 2, horizonTop - coverTop - 133),
  );
  const titleTop = coverTop + coverSize + 22;
  const hasSecondLine =
    titleTop + TITLE_HEIGHT + SECOND_LINE_HEIGHT <= horizonTop - PHONE.titleClearance;
  const stripTop = bodyTop + 4;
  const stripTitleLeft = margin + strip.size + 14;
  const panelTop = bodyTop + strip.height;

  return {
    headerTop: insets.top,
    headerPadding: 5,
    cover:
      panel === null
        ? { left: (width - coverSize) / 2, top: coverTop, size: coverSize, radius: 22 }
        : { left: margin, top: stripTop, size: strip.size, radius: strip.radius },
    title:
      panel === null
        ? {
            left: titleMargin,
            top: titleTop,
            width: width - titleMargin * 2,
            height: TITLE_HEIGHT + (hasSecondLine ? SECOND_LINE_HEIGHT : 0),
            isCompact: false,
            lines: hasSecondLine ? 2 : 1,
          }
        : {
            left: stripTitleLeft,
            top: stripTop,
            width: width - stripTitleLeft - margin,
            height: strip.size,
            isCompact: true,
            lines: 1,
          },
    panel: {
      left: 0,
      top: panelTop,
      width,
      height: horizonTop - PHONE.sunClearance - panelTop,
    },
    panelPadding: margin,
    lyrics: { fontSize: isNarrow(width) ? 22 : 25, gap: 19 },
    horizonTop,
    seek: {
      ...seekCurveFor({ width, lift, halfWidth: width / 2 - 22 }),
      lift,
      lineWidth: 4,
      sunRadius: 15,
    },
    times: { top: -16, inset: margin, isCentred: false },
    controls: {
      left: 22,
      width: width - 44,
      dropFromRim: PHONE.controlsDrop[view],
      discSize: PHONE.discSize,
    },
    pillsBottom,
  };
}

function wideLayout({ window, insets, panel }: PlayerLayoutInput): PlayerLayout {
  const { width, height } = window;
  const pillsBottom = Math.max(WIDE.pillsBottom, insets.bottom + WIDE.gapAboveSystemBar);
  const horizonTop = height - WIDE.rimHeight - (pillsBottom - WIDE.pillsBottom);
  const headerTop = insets.top + WIDE.headerDrop;
  const bodyTop = headerTop + HEADER_HEIGHT + WIDE.bodyGap;
  const bodyHeight = horizonTop - bodyTop - 4;
  const lift = 10;
  const halfWidth = Math.min(width / 2 - 74, 430);
  const seek = seekCurveFor({ width, lift, halfWidth });

  return {
    headerTop,
    headerPadding: 16,
    ...wideBody({ window, bodyTop, bodyHeight, panel }),
    horizonTop,
    seek: { ...seek, lift, lineWidth: 5, sunRadius: 19 },
    times: { top: seek.drop - lift - 8, inset: width / 2 - halfWidth - 58, isCentred: true },
    controls: {
      left: (width - WIDE.controlsWidth) / 2,
      width: WIDE.controlsWidth,
      dropFromRim: WIDE.controlsDrop,
      discSize: WIDE.discSize,
    },
    pillsBottom,
  };
}

type WideBodyInput = Pick<PlayerLayoutInput, 'window' | 'panel'> & {
  readonly bodyTop: number;
  readonly bodyHeight: number;
};

type WideBody = Pick<PlayerLayout, 'cover' | 'title' | 'panel' | 'panelPadding' | 'lyrics'>;

function wideBody(input: WideBodyInput): WideBody {
  const { width, height } = input.window;
  return height > width * 1.3 && input.panel !== null ? stackedBody(input) : besideBody(input);
}

/** Tall windows: a small cover above, the lyrics or queue below it. */
function stackedBody({ window: { width }, bodyTop, bodyHeight }: WideBodyInput): WideBody {
  const { tallMargin, tallCover } = WIDE;
  const top = bodyTop + 8;
  const titleLeft = tallMargin + tallCover + 20;
  const panelTop = top + tallCover + 40;
  return {
    cover: { left: tallMargin, top, size: tallCover, radius: 18 },
    title: {
      left: titleLeft,
      top: top + (tallCover - TITLE_HEIGHT) / 2,
      width: width - titleLeft - tallMargin,
      height: TITLE_HEIGHT,
      isCompact: false,
      lines: 1,
    },
    panel: {
      left: tallMargin,
      top: panelTop,
      width: width - tallMargin * 2,
      height: bodyTop + bodyHeight - 20 - panelTop,
    },
    panelPadding: 0,
    lyrics: { fontSize: 34, gap: 30 },
  };
}

/** The cover alone in the middle, or with the lyrics or queue beside it. */
function besideBody({ window: { width }, panel, bodyTop, bodyHeight }: WideBodyInput): WideBody {
  const isLarge = width > 1000;
  const columnWidth = panel === null ? width : width / 2 - 56;
  const columnLeft = panel === null ? 0 : WIDE.margin;
  const wantedSize =
    panel === null
      ? Math.min(bodyHeight - 120, width - 150)
      : Math.min(bodyHeight - (isLarge ? 96 : 76), columnWidth - 8);
  const size = Math.max(MIN_COVER, wantedSize);
  const left = columnLeft + (columnWidth - size) / 2;
  const top =
    panel === null
      ? bodyTop
      : bodyTop + Math.max(0, (bodyHeight - size - WIDE.titleGap - TITLE_HEIGHT) / 2);
  const radius = rimRadius(width);
  /** How far the rim has fallen away in the middle of the right half. */
  const rimDrop = radius - Math.sqrt(radius ** 2 - (width / 4) ** 2);
  return {
    cover: { left, top, size, radius: panel === null ? 26 : 24 },
    title: {
      left,
      top: top + size + WIDE.titleGap,
      width: size,
      height: TITLE_HEIGHT,
      isCompact: false,
      lines: 1,
    },
    panel: {
      left: width / 2 + 16,
      top: bodyTop,
      width: width / 2 - 16 - WIDE.margin,
      height: bodyHeight + rimDrop - 26,
    },
    panelPadding: 0,
    lyrics: { fontSize: isLarge ? 30 : 24, gap: 18 },
  };
}
