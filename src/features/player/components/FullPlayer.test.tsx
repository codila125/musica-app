import { afterEach, beforeEach, describe, expect, it, jest } from 'bun:test';
import { act, fireEvent, screen } from '@testing-library/react';
import { NEXT_TRACK, openPlayer, renderPhonePlayer, TRACK } from './player-dock.test-support';
import { playerLayoutFor } from './player-layout';
import { dragTouch } from './touch-drag.test-support';

let player: ReturnType<typeof renderPhonePlayer> | null = null;

function openFullPlayer(...options: Parameters<typeof renderPhonePlayer>): void {
  player = renderPhonePlayer(...options);
  openPlayer();
}

afterEach(() => {
  player?.restore();
  player = null;
});

const WITH_QUEUE = {
  hasNext: true,
  queueTracks: [TRACK, NEXT_TRACK],
  onSelectQueueTrack: () => {},
};

describe('FullPlayer controls', () => {
  it('calls playback controls when their buttons are pressed', () => {
    // Given a song in the middle of the queue
    const pressed: string[] = [];
    openFullPlayer({
      hasNext: true,
      hasPrevious: true,
      onPressPlayPause: () => pressed.push('play'),
      onPressNext: () => pressed.push('next'),
      onPressPrevious: () => pressed.push('previous'),
    });

    // When each control is pressed
    fireEvent.click(screen.getByLabelText('Play'));
    fireEvent.click(screen.getByLabelText('Next track'));
    fireEvent.click(screen.getByLabelText('Previous track'));

    // Then each does its own thing once
    expect(pressed).toEqual(['play', 'next', 'previous']);
  });

  it('does not call unavailable next and previous controls', () => {
    // Given the only song in the queue
    let skips = 0;
    const handleSkip = (): void => {
      skips += 1;
    };
    openFullPlayer({ onPressNext: handleSkip, onPressPrevious: handleSkip });

    // When the unavailable controls are pressed
    fireEvent.click(screen.getByLabelText('Next track'));
    fireEvent.click(screen.getByLabelText('Previous track'));

    // Then nothing is skipped
    expect(skips).toBe(0);
  });

  it('names the playback mode and changes it', () => {
    // Given shuffle is on
    let changes = 0;
    openFullPlayer({
      playbackMode: 'shuffle',
      onPressPlaybackMode: () => {
        changes += 1;
      },
    });

    // When the mode button is pressed
    fireEvent.click(screen.getByLabelText('Shuffle on'));

    // Then another mode is asked for
    expect(changes).toBe(1);
  });

  it('likes the song', () => {
    // Given a song that is not liked
    let likes = 0;
    openFullPlayer({
      isLiked: false,
      onPressLike: () => {
        likes += 1;
      },
    });

    // When the heart is pressed
    fireEvent.click(screen.getByLabelText('Like track'));

    // Then the song is liked
    expect(likes).toBe(1);
  });

  it('says when the song is already liked', () => {
    // Given a liked song

    // When the player opens
    openFullPlayer({ isLiked: true, onPressLike: () => {} });

    // Then the heart offers to unlike it
    expect(screen.getByLabelText('Unlike track')).toBeTruthy();
  });

  it('downloads the song', () => {
    // Given a song that is not downloaded
    let downloads = 0;
    openFullPlayer({
      downloadAction: {
        isDownloaded: false,
        isDownloading: false,
        onDownload: () => {
          downloads += 1;
        },
      },
    });

    // When Download is pressed
    fireEvent.click(screen.getByText('Download'));

    // Then the download starts
    expect(downloads).toBe(1);
  });

  it('says when the song is saved', () => {
    // Given a downloaded song

    // When the player opens
    openFullPlayer({
      downloadAction: { isDownloaded: true, isDownloading: false, onDownload: () => {} },
    });

    // Then there is nothing left to download
    expect(screen.getByText('Saved')).toBeTruthy();
    expect(screen.queryByLabelText('Download track')).toBeNull();
  });
});

describe('FullPlayer seeking', () => {
  const PROGRESS = { progress: { currentTime: 42, duration: 185 } };

  it('shows the current and total time', () => {
    // Given a song 42 seconds in

    // When the player opens
    openFullPlayer({}, PROGRESS);

    // Then both ends of the curve have their time
    expect(screen.getByTestId('playback-start-time').textContent).toBe('0:42');
    expect(screen.getByText('3:05')).toBeTruthy();
  });

  it('plays from where the playhead is dropped', () => {
    // Given a curve that ends at the right
    let soughtTo = -1;
    openFullPlayer(
      {
        onSeek: (seconds) => {
          soughtTo = seconds;
        },
      },
      PROGRESS,
    );
    const drag = dragTouch(screen.getByTestId('playback-seek'), { pageX: 411 / 2, pageY: 22 });

    // When the playhead is dragged from the middle past the end
    drag.start();
    drag.moveTo({ pageX: 411, pageY: 60 });
    const shownWhileDragging = screen.getByTestId('playback-start-time').textContent;
    drag.end();

    // Then the time follows the finger and the song jumps there
    expect(shownWhileDragging).toBe('3:05');
    expect(soughtTo).toBe(185);
  });

  it('ignores touches well below the curve', () => {
    // Given the open player
    let seeks = 0;
    openFullPlayer(
      {
        onSeek: () => {
          seeks += 1;
        },
      },
      PROGRESS,
    );
    const { seek } = playerLayoutFor({
      window: { width: 411, height: 890 },
      insets: { top: 0, bottom: 0 },
      windowClass: 'phone',
      panel: null,
    });

    // When the record is touched under the top of the curve
    const tap = dragTouch(screen.getByTestId('playback-seek'), {
      pageX: 411 / 2,
      pageY: 22 + seek.drop + 20,
    });
    tap.start();
    tap.end();

    // Then the song does not jump
    expect(seeks).toBe(0);
  });
});

describe('FullPlayer queue', () => {
  it('shows the songs that are next', () => {
    // Given a song with one after it
    openFullPlayer(WITH_QUEUE);

    // When the queue opens
    fireEvent.click(screen.getByLabelText('Open Up Next'));

    // Then only the next song is in it
    expect(screen.getByText('Next up')).toBeTruthy();
    expect(screen.getByTestId('queue-track-row-track-2')).toBeTruthy();
    expect(screen.queryByTestId('queue-track-row-track-1')).toBeNull();
  });

  it('plays a selected song and goes back to the cover', () => {
    // Given the open queue
    let selectedTrackId = '';
    openFullPlayer({
      ...WITH_QUEUE,
      onSelectQueueTrack: ({ id }) => {
        selectedTrackId = id;
      },
    });
    fireEvent.click(screen.getByLabelText('Open Up Next'));

    // When the next song is pressed
    fireEvent.click(screen.getByLabelText('Play Track Two'));

    // Then it plays and the queue closes
    expect(selectedTrackId).toBe(NEXT_TRACK.id);
    expect(screen.queryByText('Next up')).toBeNull();
  });

  it('stays open when a song is removed', () => {
    // Given the open queue
    let removedTrackId = '';
    openFullPlayer({
      ...WITH_QUEUE,
      onRemoveQueueTrack: ({ id }) => {
        removedTrackId = id;
      },
    });
    fireEvent.click(screen.getByLabelText('Open Up Next'));

    // When the next song is removed
    fireEvent.click(screen.getByLabelText('Remove Track Two from Up Next'));

    // Then it is taken out and the queue is still open
    expect(removedTrackId).toBe(NEXT_TRACK.id);
    expect(screen.getByText('Next up')).toBeTruthy();
  });

  it('gives way to the lyrics', () => {
    // Given the open queue
    openFullPlayer({ ...WITH_QUEUE, track: { ...TRACK, lyrics: 'First line' } });
    fireEvent.click(screen.getByLabelText('Open Up Next'));

    // When lyrics are pressed
    fireEvent.click(screen.getByLabelText('Show lyrics'));

    // Then only the lyrics are open
    expect(screen.getByText('First line')).toBeTruthy();
    expect(screen.queryByText('Next up')).toBeNull();
  });
});

describe('FullPlayer feedback', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it('shows a loading indicator while a song keeps buffering', () => {
    // Given a song that is buffering
    openFullPlayer({ isPlaying: true, isBuffering: true });

    // When it takes longer than a moment
    act(() => {
      jest.advanceTimersByTime(400);
    });

    // Then the loading indicator is visible
    expect(screen.getByTestId('playback-loading')).toBeTruthy();
  });

  it('does not flash the loading indicator for a song that starts quickly', () => {
    // Given a song that is buffering
    openFullPlayer({ isPlaying: true, isBuffering: true });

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
    openFullPlayer({
      playbackFailure: 'unreachable',
      onPressPlayPause: () => {
        retries += 1;
      },
    });

    // When the listener tries again
    fireEvent.click(screen.getByText('Try again'));

    // Then the reason was shown and the song is retried
    expect(screen.getByText('Can’t load this song')).toBeTruthy();
    expect(screen.getByText('Check your connection.')).toBeTruthy();
    expect(retries).toBe(1);
  });

  it('says when a song cannot be played', () => {
    // Given a song the phone cannot play

    // When the player is shown
    openFullPlayer({ playbackFailure: 'unplayable' });

    // Then the message does not mention the connection
    expect(screen.getByText('This song can’t be played')).toBeTruthy();
    expect(screen.queryByText('Check your connection.')).toBeNull();
  });
});
