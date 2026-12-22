import { PAGE_MARGIN } from '@/shared/theme';

export const ALBUM_COLUMN_GAP = 17;

/** Width of one album cover when `columns` of them fill a page between its margins. */
export function albumTileSize(pageWidth: number, columns: number): number {
  return Math.floor((pageWidth - PAGE_MARGIN * 2 - ALBUM_COLUMN_GAP * (columns - 1)) / columns);
}
