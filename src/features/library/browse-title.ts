import type { WindowClass } from '@/shared/layout/window-layout';

/** Which of three sizes a page's title is set in. */
export type BrowseTitleSize = 'large' | 'medium' | 'small';

/** Two lines hold about this many letters. */
const LONGEST_TITLES = { large: 22, medium: 34 } as const;

/** The longest word that fits on one line; a longer one would be broken in the middle. */
const LONGEST_WORDS: Readonly<
  Record<WindowClass, { readonly large: number; readonly medium: number }>
> = {
  phone: { large: 11, medium: 13 },
  medium: { large: 8, medium: 11 },
  large: { large: 16, medium: 22 },
};

/** Long names are set smaller, so two lines hold most of them. */
export function browseTitleSize(title: string, windowClass: WindowClass): BrowseTitleSize {
  const longestWord = Math.max(...title.split(/\s+/).map((word) => word.length));
  const words = LONGEST_WORDS[windowClass];
  if (title.length <= LONGEST_TITLES.large && longestWord <= words.large) return 'large';
  if (title.length <= LONGEST_TITLES.medium && longestWord <= words.medium) return 'medium';
  return 'small';
}
