import { describe, expect, it } from 'bun:test';
import { render, screen } from '@testing-library/react';

import { PlaybackProgress } from './PlaybackProgress';

function renderProgress(currentTime: number, duration: number) {
  return render(
    <PlaybackProgress
      currentTime={currentTime}
      duration={duration}
      trackId="track-1"
      onSeek={() => {}}
    />,
  );
}

describe('PlaybackProgress', () => {
  it('keeps the time labels a fixed width as playback advances', () => {
    // Given progress showing a single-digit minute position
    const { rerender } = renderProgress(5, 3600);
    const shortElapsedWidth = getComputedStyle(screen.getByTestId('playback-start-time')).width;
    const shortTotalWidth = getComputedStyle(screen.getByText('60:00')).width;

    // When the elapsed time grows by an extra digit
    rerender(
      <PlaybackProgress
        currentTime={605}
        duration={3600}
        trackId="track-1"
        onSeek={() => {}}
      />,
    );
    const longElapsedWidth = getComputedStyle(screen.getByTestId('playback-start-time')).width;

    // Then the labels keep their width so the seek bar never resizes
    expect(shortElapsedWidth).toBe('44px');
    expect(longElapsedWidth).toBe('44px');
    expect(shortTotalWidth).toBe('44px');
  });

  it('leaves a gap between the seek bar and the times', () => {
    // Given progress rendered between the elapsed and total time labels
    renderProgress(42, 185);

    // When the slider's spacing is inspected
    const slider = screen.getByRole('slider');

    // Then it is separated from the labels on both sides
    expect(getComputedStyle(slider).marginLeft).toBe('8px');
    expect(getComputedStyle(slider).marginRight).toBe('8px');
  });
});
