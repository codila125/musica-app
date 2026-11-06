import { describe, expect, it } from 'bun:test';
import { render, screen } from '@testing-library/react';

import type { Track } from '@/shared/types/track';

import { PlayerBar } from './PlayerBar';

const TRACK: Track = {
  id: 'track-1',
  uri: 'file:///music/track-1.mp3',
  title: 'Track One',
  durationMs: 1000,
};

describe('PlayerBar sleep timer control', () => {
  it('places the sleep timer beside shuffle and keeps the arrow centered', () => {
    // Given a player with like and shuffle controls
    render(
      <PlayerBar
        track={TRACK}
        isPlaying={false}
        hasNext
        hasPrevious={false}
        isLiked={false}
        playbackMode="normal"
        onSeek={() => {}}
        onPressPlayPause={() => {}}
        onPressNext={() => {}}
        onPressPrevious={() => {}}
        onPressLike={() => {}}
        onPressPlaybackMode={() => {}}
      />,
    );

    // When the top controls are laid out
    const [leading, lyricsToggle, trailing] = Array.from(
      screen.getByTestId('player-top-controls').children,
    );
    const sleepTimer = screen.getByTestId('sleep-timer-button');
    const shuffle = screen.getByTestId('shuffle-button');

    // Then sleep timer leads shuffle on the right, and equal sides centre the arrow
    expect(lyricsToggle).toBe(screen.getByTestId('lyrics-toggle'));
    expect(trailing?.contains(sleepTimer)).toBe(true);
    expect(sleepTimer.compareDocumentPosition(shuffle) & Node.DOCUMENT_POSITION_FOLLOWING).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
    expect(getComputedStyle(leading as Element).flexGrow).toBe('1');
    expect(getComputedStyle(trailing as Element).flexGrow).toBe('1');
  });
});
