import { afterEach, beforeEach, describe, expect, it, jest } from 'bun:test';
import { act, fireEvent, screen } from '@testing-library/react';
import { renderPlayerBar } from './PlayerBar.test-support';

beforeEach(() => {
  jest.useFakeTimers();
});

afterEach(() => {
  jest.useRealTimers();
});

describe('PlayerBar feedback', () => {
  it('shows a loading indicator while a song keeps buffering', () => {
    // Given a song that is buffering
    renderPlayerBar({ isPlaying: true, isBuffering: true });

    // When it takes longer than a moment
    act(() => {
      jest.advanceTimersByTime(400);
    });

    // Then the loading indicator is visible
    expect(screen.getByTestId('playback-loading')).toBeTruthy();
  });

  it('does not flash the loading indicator for a song that starts quickly', () => {
    // Given a song that is buffering
    renderPlayerBar({ isPlaying: true, isBuffering: true });

    // When only a moment has passed
    act(() => {
      jest.advanceTimersByTime(200);
    });

    // Then the pause icon is still shown
    expect(screen.queryByTestId('playback-loading')).toBeNull();
  });

  it('says when the server cannot be reached and offers to try again', () => {
    // Given a song that failed because of the connection
    let retries = 0;
    renderPlayerBar({
      playbackFailure: 'unreachable',
      onPressPlayPause: () => {
        retries += 1;
      },
    });

    // When the listener tries again
    fireEvent.click(screen.getByText('Try again'));

    // Then the reason was shown and the song is retried
    expect(screen.getByText('Can’t load this song. Check your connection.')).toBeTruthy();
    expect(retries).toBe(1);
  });

  it('says when a song cannot be played', () => {
    // Given a song the phone cannot play

    // When the player is shown
    renderPlayerBar({ playbackFailure: 'unplayable' });

    // Then the message does not mention the connection
    expect(screen.getByText('This song can’t be played.')).toBeTruthy();
  });
});
