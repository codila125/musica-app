import { afterEach, describe, expect, it } from 'bun:test';
import { fireEvent, render, screen } from '@testing-library/react';

import type { Track } from '@/shared/types/track';

import { PlayerBar } from './PlayerBar';

const TRACK: Track = {
  id: 'track-1',
  uri: 'file:///music/track-1.mp3',
  title: 'Track One',
  durationMs: 1000,
};

const NEXT_TRACK: Track = {
  id: 'track-2',
  uri: 'file:///music/track-2.mp3',
  title: 'Track Two',
  durationMs: 1000,
};

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

describe('PlayerBar', () => {
  it('shows shuffle in the top player row beside the centered lyrics arrow', () => {
    // Given a player with shuffle disabled
    let shuffleCount = 0;
    render(
      <PlayerBar
        track={TRACK}
        isPlaying={false}
        currentTime={0}
        duration={1}
        hasNext
        hasPrevious={false}
        playbackMode="normal"
        onSeek={() => {}}
        onPressPlayPause={() => {}}
        onPressNext={() => {}}
        onPressPrevious={() => {}}
        onPressPlaybackMode={() => {
          shuffleCount += 1;
        }}
      />,
    );

    // When the shuffle control is pressed
    const topControls = screen.getByTestId('player-top-controls');
    const lyricsToggle = screen.getByTestId('lyrics-toggle');
    const shuffleButton = screen.getByTestId('shuffle-button');
    fireEvent.click(shuffleButton);

    // Then the arrow and shuffle share the player row and shuffle toggles
    expect(getComputedStyle(topControls).flexDirection).toBe('row');
    expect(getComputedStyle(topControls).alignItems).toBe('center');
    const playerBar = screen.getByTestId('player-bar');
    expect(getComputedStyle(playerBar).paddingTop).toBe('0px');
    expect(getComputedStyle(playerBar).paddingBottom).toBe('14px');
    expect(topControls.contains(lyricsToggle)).toBe(true);
    expect(topControls.contains(shuffleButton)).toBe(true);
    expect(Array.from(topControls.children).indexOf(lyricsToggle)).toBe(1);
    expect(getComputedStyle(topControls.children[0]).width).toBe('28px');
    expect(getComputedStyle(topControls.children[2]).width).toBe('28px');
    expect(getComputedStyle(shuffleButton).width).toBe('28px');
    expect(getComputedStyle(shuffleButton).height).toBe('28px');
    expect(getComputedStyle(screen.getByTestId('shuffle-icon')).width).toBe('28px');
    expect(shuffleCount).toBe(1);
  });

  it('shows the upcoming tracks from the player queue', () => {
    // Given a player bar with one upcoming track
    render(
      <PlayerBar
        track={TRACK}
        isPlaying={false}
        currentTime={0}
        duration={1}
        hasNext
        hasPrevious={false}
        queueTracks={[TRACK, NEXT_TRACK]}
        onSeek={() => {}}
        onPressPlayPause={() => {}}
        onPressNext={() => {}}
        onPressPrevious={() => {}}
        onSelectQueueTrack={() => {}}
      />,
    );

    // When the Up Next control is opened
    fireEvent.click(screen.getByLabelText('Open Up Next'));

    // Then the current and upcoming tracks are visible
    expect(screen.getByTestId('scroll-panel')).toBeTruthy();
    expect(screen.queryByTestId('up-next-sheet')).toBeNull();
    expect(screen.getByText('Currently playing')).toBeTruthy();
    expect(screen.getByText('Next in queue')).toBeTruthy();
    expect(screen.getByText('Track Two')).toBeTruthy();
  });

  it('disables queue scrolling while the drag handle is active', () => {
    // Given the Up Next panel open in its shared scroll container
    render(
      <PlayerBar
        track={TRACK}
        isPlaying
        currentTime={0}
        duration={1}
        hasNext
        hasPrevious={false}
        queueTracks={[TRACK, NEXT_TRACK]}
        onSeek={() => {}}
        onPressPlayPause={() => {}}
        onPressNext={() => {}}
        onPressPrevious={() => {}}
        onSelectQueueTrack={() => {}}
        onReorderQueueTrack={() => {}}
      />,
    );
    fireEvent.click(screen.getByLabelText('Open Up Next'));
    const dragHandle = screen.getByLabelText('Reorder Track Two');
    const scrollView = screen.getByTestId('scroll-panel-scroll');
    const touch = { identifier: 1, pageX: 0, pageY: 0, target: dragHandle };

    // When the user starts dragging from the queue handle
    fireEvent.touchStart(dragHandle, { touches: [touch], changedTouches: [touch] });

    // Then the parent scroll view is disabled for the duration of the drag
    expect(getComputedStyle(scrollView).touchAction).toBe('none');

    fireEvent.touchEnd(dragHandle, { touches: [], changedTouches: [touch] });
    expect(getComputedStyle(scrollView).touchAction).not.toBe('none');
  });

  it('plays a selected upcoming track and collapses the shared panel', () => {
    // Given the Up Next content open in the lyrics panel
    let selectedTrackId = '';
    render(
      <PlayerBar
        track={TRACK}
        isPlaying
        currentTime={0}
        duration={1}
        hasNext
        hasPrevious={false}
        queueTracks={[TRACK, NEXT_TRACK]}
        onSeek={() => {}}
        onPressPlayPause={() => {}}
        onPressNext={() => {}}
        onPressPrevious={() => {}}
        onSelectQueueTrack={(track) => {
          selectedTrackId = track.id;
        }}
      />,
    );
    fireEvent.click(screen.getByLabelText('Open Up Next'));

    // When the upcoming track is selected
    fireEvent.click(screen.getByLabelText('Play Track Two'));

    // Then the player selects it and closes the panel
    expect(selectedTrackId).toBe(NEXT_TRACK.id);
    expect(screen.queryByTestId('scroll-panel')).toBeNull();
  });

  it('forwards an upcoming track removal and keeps the panel open', () => {
    // Given the Up Next panel open for a queue with one upcoming track
    let removedTrackId = '';
    render(
      <PlayerBar
        track={TRACK}
        isPlaying
        currentTime={0}
        duration={1}
        hasNext
        hasPrevious={false}
        queueTracks={[TRACK, NEXT_TRACK]}
        onSeek={() => {}}
        onPressPlayPause={() => {}}
        onPressNext={() => {}}
        onPressPrevious={() => {}}
        onSelectQueueTrack={() => {}}
        onRemoveQueueTrack={(selectedTrack) => {
          removedTrackId = selectedTrack.id;
        }}
      />,
    );
    fireEvent.click(screen.getByLabelText('Open Up Next'));

    // When the upcoming track's remove action is pressed
    fireEvent.click(screen.getByLabelText('Remove Track Two from Up Next'));

    // Then the track is removed and the player panel stays open
    expect(removedTrackId).toBe(NEXT_TRACK.id);
    expect(screen.getByTestId('scroll-panel')).toBeTruthy();
  });

  it('places the queue button left of elapsed time and separates the progress row', () => {
    // Given a player bar with queue and download controls
    render(
      <PlayerBar
        track={TRACK}
        isPlaying
        currentTime={0}
        duration={1}
        hasNext
        hasPrevious={false}
        queueTracks={[TRACK, NEXT_TRACK]}
        onSeek={() => {}}
        onPressPlayPause={() => {}}
        onPressNext={() => {}}
        onPressPrevious={() => {}}
        onSelectQueueTrack={() => {}}
        downloadAction={{
          isDownloaded: false,
          isDownloading: false,
          onDownload: () => {},
        }}
      />,
    );

    // When the elapsed time, queue button and download button are inspected
    const elapsedTime = screen.getByTestId('playback-start-time');
    const queueControl = screen.getByTestId('queue-control');
    const downloadControl = screen.getByTestId('download-control');
    const progressRow = screen.getByTestId('playback-progress-row');
    const queueButton = screen.getByLabelText('Open Up Next');

    // Then the queue sits left of elapsed time and the progress row has more separation
    expect(queueControl.parentElement).toBe(elapsedTime.parentElement);
    expect(Array.from(elapsedTime.parentElement?.children ?? []).indexOf(queueControl)).toBe(0);
    expect(Array.from(elapsedTime.parentElement?.children ?? []).indexOf(elapsedTime)).toBe(1);
    expect(getComputedStyle(queueControl).marginRight).toBe(
      getComputedStyle(downloadControl).marginLeft,
    );
    expect(getComputedStyle(queueButton).width).toBe('28px');
    expect(getComputedStyle(queueButton).height).toBe('28px');
    expect(getComputedStyle(progressRow).marginTop).toBe('16px');
    expect(
      Array.from(screen.getByTestId('player-top-controls').children).indexOf(
        screen.getByTestId('lyrics-toggle'),
      ),
    ).toBe(1);
  });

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
