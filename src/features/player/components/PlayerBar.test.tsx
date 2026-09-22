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

describe('PlayerBar', () => {
  it('shows the artist beneath the song title', () => {
    // Given a player bar with a track artist
    const track = { ...TRACK, artist: 'Artist One' };

    // When the player bar renders
    render(
      <PlayerBar
        track={track}
        isPlaying={false}
        currentTime={0}
        duration={1}
        hasNext={false}
        hasPrevious={false}
        onSeek={() => {}}
        onPressPlayPause={() => {}}
        onPressNext={() => {}}
        onPressPrevious={() => {}}
      />,
    );

    // Then the artist is visible below the title
    expect(screen.getByText('Track One')).toBeTruthy();
    expect(screen.getByText('Artist One')).toBeTruthy();
  });

  it('calls playback controls when their buttons are pressed', () => {
    // Given a player bar with all controls available
    let playCount = 0;
    let nextCount = 0;
    let previousCount = 0;

    // When each control is pressed
    render(
      <PlayerBar
        track={TRACK}
        isPlaying={false}
        currentTime={0}
        duration={1}
        hasNext
        hasPrevious
        onSeek={() => {}}
        onPressPlayPause={() => {
          playCount += 1;
        }}
        onPressNext={() => {
          nextCount += 1;
        }}
        onPressPrevious={() => {
          previousCount += 1;
        }}
      />,
    );
    fireEvent.click(screen.getByLabelText('Play'));
    fireEvent.click(screen.getByLabelText('Next track'));
    fireEvent.click(screen.getByLabelText('Previous track'));

    // Then each handler runs once
    expect(playCount).toBe(1);
    expect(nextCount).toBe(1);
    expect(previousCount).toBe(1);
  });

  it('does not call unavailable next and previous controls', () => {
    // Given a player bar at the ends of the queue
    let nextCount = 0;
    let previousCount = 0;

    // When the unavailable controls are pressed
    render(
      <PlayerBar
        track={TRACK}
        isPlaying
        currentTime={0}
        duration={1}
        hasNext={false}
        hasPrevious={false}
        onSeek={() => {}}
        onPressPlayPause={() => {}}
        onPressNext={() => {
          nextCount += 1;
        }}
        onPressPrevious={() => {
          previousCount += 1;
        }}
      />,
    );
    fireEvent.click(screen.getByLabelText('Next track'));
    fireEvent.click(screen.getByLabelText('Previous track'));

    // Then neither unavailable handler runs
    expect(nextCount).toBe(0);
    expect(previousCount).toBe(0);
  });

  it('forwards dragged playback progress to the seek handler', () => {
    // Given a player bar with a loaded track and current playback position
    let soughtTo = -1;

    render(
      <PlayerBar
        track={TRACK}
        isPlaying
        hasNext={false}
        hasPrevious={false}
        currentTime={12}
        duration={120}
        onSeek={(seconds) => {
          soughtTo = seconds;
        }}
        onPressPlayPause={() => {}}
        onPressNext={() => {}}
        onPressPrevious={() => {}}
      />,
    );

    // When the playback slider is dragged
    fireEvent.change(screen.getByRole('slider'), { target: { value: '42' } });

    // Then it requests playback at the dragged position
    expect(soughtTo).toBe(42);
  });

  it('shows the current and total playback time around the slider', () => {
    // Given a player bar with a current position and known duration

    // When the player bar renders
    render(
      <PlayerBar
        track={TRACK}
        isPlaying
        hasNext={false}
        hasPrevious={false}
        currentTime={42}
        duration={185}
        onSeek={() => {}}
        onPressPlayPause={() => {}}
        onPressNext={() => {}}
        onPressPrevious={() => {}}
      />,
    );

    // Then it shows elapsed time on the left and total time on the right
    expect(screen.getByText('0:42')).toBeTruthy();
    expect(screen.getByText('3:05')).toBeTruthy();
  });

  it('downloads the current track from the progress row', () => {
    // Given a track that is not downloaded
    let downloadCount = 0;

    // When the download control beside the total duration is pressed
    render(
      <PlayerBar
        track={TRACK}
        isPlaying
        currentTime={42}
        duration={185}
        hasNext={false}
        hasPrevious={false}
        onSeek={() => {}}
        onPressPlayPause={() => {}}
        onPressNext={() => {}}
        onPressPrevious={() => {}}
        downloadAction={{
          isDownloaded: false,
          isDownloading: false,
          onDownload: () => {
            downloadCount += 1;
          },
        }}
      />,
    );
    fireEvent.click(screen.getByLabelText('Download track'));

    // Then the current track download is requested
    expect(downloadCount).toBe(1);
  });

  it('separates the download control from the total duration', () => {
    // Given a player bar with a download action

    // When the progress row renders
    render(
      <PlayerBar
        track={TRACK}
        isPlaying
        currentTime={42}
        duration={185}
        hasNext={false}
        hasPrevious={false}
        onSeek={() => {}}
        onPressPlayPause={() => {}}
        onPressNext={() => {}}
        onPressPrevious={() => {}}
        downloadAction={{
          isDownloaded: false,
          isDownloading: false,
          onDownload: () => {},
        }}
      />,
    );

    // Then the download control has visible space after the total duration
    expect(getComputedStyle(screen.getByTestId('download-control')).marginLeft).toBe('8px');
  });
});
