import type { PlaybackFailure } from '@/lib/playback-failure';
import type { Notice } from '@/shared/overlays/notice.store';

/** What to tell the listener for each way a song can stop. */
export const FAILURE_WORDS: Readonly<
  Record<PlaybackFailure, Pick<Notice, 'glyph' | 'title' | 'message'>>
> = {
  unreachable: {
    glyph: 'wifi-off',
    title: 'Can’t load this song',
    message: 'Check your connection.',
  },
  unplayable: { glyph: 'music-off', title: 'This song can’t be played' },
};
