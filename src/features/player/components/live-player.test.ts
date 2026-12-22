import { describe, expect, it } from 'bun:test';

import type { DockedPlayer } from '@/features/player/player-dock.store';
import { makeTrack } from '@/features/player/test-helpers';

import { withLivePlayback } from './live-player';

const NOTHING = (): void => {};
const DOCKED: DockedPlayer = {
  track: makeTrack('first'),
  isPlaying: true,
  hasNext: true,
  hasPrevious: false,
  isLiked: true,
  queueTracks: [makeTrack('first'), makeTrack('second')],
  onSeek: NOTHING,
  onPressPlayPause: NOTHING,
  onPressNext: NOTHING,
  onPressPrevious: NOTHING,
};
const LIVE = {
  currentTrack: makeTrack('first'),
  isPlaying: false,
  isBuffering: false,
  playbackFailure: null,
  queueTracks: [makeTrack('first')],
  hasNext: false,
  hasPrevious: false,
};

describe('withLivePlayback', () => {
  it('shows a pause made after the screen closed', () => {
    // Given controls handed over while the song played

    // When playback has since paused
    const player = withLivePlayback(DOCKED, LIVE);

    // Then the player shows it paused and keeps what it knows about the song
    expect(player.isPlaying).toBe(false);
    expect(player.isLiked).toBe(true);
  });

  it('forgets likes and downloads that belong to an earlier song', () => {
    // Given controls handed over for the first song

    // When the second one is playing
    const player = withLivePlayback(DOCKED, { ...LIVE, currentTrack: makeTrack('second') });

    // Then the first song's heart is not shown on it
    expect(player.track.id).toBe('second');
    expect(player.isLiked).toBeUndefined();
  });

  it('keeps the handed-over song until playback has one', () => {
    // Given nothing loaded yet

    // When the player is brought up to date
    const player = withLivePlayback(DOCKED, { ...LIVE, currentTrack: null });

    // Then nothing changes
    expect(player).toBe(DOCKED);
  });
});
