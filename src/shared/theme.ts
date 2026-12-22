import type { Palette } from '@/shared/palettes';

export type ThemeColor = keyof Palette['colors'];

/** Every page starts and ends its content this far from the edges. */
export const PAGE_MARGIN = 20;
