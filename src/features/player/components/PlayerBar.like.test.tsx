import { describe, expect, it } from 'bun:test';
import { fireEvent, render, screen } from '@testing-library/react';

import type { Track } from '@/shared/types/track';

import { PlayerBar } from './PlayerBar';

const TRACK: Track = {
  id: 'track-1',
  uri: 'file:///music/track-1.mp3',
  title: 'Track One',
  durationMs: 1000,
};

describe('PlayerBar like control', () => {
  it('places a like button opposite shuffle and sends the like action', () => {
    // Given a player with an unliked track and shuffle disabled
    let likeCount = 0;
    render(
      <PlayerBar
        track={TRACK}
        isPlaying={false}
        currentTime={0}
        duration={1}
        hasNext
        hasPrevious={false}
        isLiked={false}
        playbackMode="normal"
        onSeek={() => {}}
        onPressPlayPause={() => {}}
        onPressNext={() => {}}
        onPressPrevious={() => {}}
        onPressLike={() => {
          likeCount += 1;
        }}
        onPressPlaybackMode={() => {}}
      />,
    );

    // When the like control is pressed
    const topControls = screen.getByTestId('player-top-controls');
    const likeButton = screen.getByLabelText('Like track');
    const lyricsToggle = screen.getByTestId('lyrics-toggle');
    const shuffleButton = screen.getByTestId('shuffle-button');
    fireEvent.click(likeButton);

    // Then like is opposite shuffle, sized like a player action, and invokes its handler
    expect(Array.from(topControls.children).indexOf(likeButton)).toBe(0);
    expect(Array.from(topControls.children).indexOf(lyricsToggle)).toBe(1);
    expect(Array.from(topControls.children).indexOf(shuffleButton)).toBe(2);
    expect(getComputedStyle(likeButton).width).toBe('28px');
    expect(getComputedStyle(likeButton).height).toBe('28px');
    expect(likeCount).toBe(1);
  });

  it('shows the liked state on the heart control', () => {
    // Given a player whose current track is already liked
    render(
      <PlayerBar
        track={TRACK}
        isPlaying={false}
        currentTime={0}
        duration={1}
        hasNext={false}
        hasPrevious={false}
        isLiked
        onSeek={() => {}}
        onPressPlayPause={() => {}}
        onPressNext={() => {}}
        onPressPrevious={() => {}}
        onPressLike={() => {}}
      />,
    );

    // When the player shows its like control
    const unlikeButton = screen.getByLabelText('Unlike track');

    // Then the control reports that the track is liked
    expect(unlikeButton).toBeTruthy();
  });
});
