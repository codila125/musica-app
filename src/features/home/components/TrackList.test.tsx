import { describe, expect, it, spyOn } from 'bun:test';
import { fireEvent, render, screen } from '@testing-library/react';

import * as trackArtwork from '@/shared/components/TrackArtwork';
import type { Track } from '@/shared/types/track';

import { TrackList } from './TrackList';

const TRACK: Track = {
  id: 'track-1',
  uri: 'file:///music/track-1.mp3',
  title: 'Track One',
  durationMs: 65_000,
};

describe('TrackList', () => {
  it('limits the track render window', () => {
    // Given a large track list
    const tracks = Array.from({ length: 100 }, (_, index) => ({
      ...TRACK,
      id: `track-${index}`,
      title: `Track ${index}`,
    }));

    // When the list is rendered
    render(
      <TrackList
        tracks={tracks}
        currentTrackId={null}
        isLoadingMore={false}
        hasMore={false}
        contentPaddingTop={0}
        onTrackPress={() => {}}
      />,
    );

    // Then rows beyond the initial batch are not mounted
    expect(screen.getByText('Track 0')).toBeTruthy();
    expect(screen.queryByText('Track 8')).toBeNull();
  });

  it('keeps unchanged rows mounted when another track becomes current', () => {
    // Given a list with a stable track press handler
    const artworkSpy = spyOn(trackArtwork, 'TrackArtwork');
    const handleTrackPress = (): void => {};
    const { rerender } = render(
      <TrackList
        tracks={[TRACK]}
        currentTrackId={null}
        isLoadingMore={false}
        hasMore={false}
        contentPaddingTop={0}
        onTrackPress={handleTrackPress}
      />,
    );
    const initialArtworkRenderCount = artworkSpy.mock.calls.length;

    // When a different, non-visible track becomes current
    rerender(
      <TrackList
        tracks={[TRACK]}
        currentTrackId="another-track"
        isLoadingMore={false}
        hasMore={false}
        contentPaddingTop={0}
        onTrackPress={handleTrackPress}
      />,
    );

    // Then the unchanged row does not render again
    try {
      expect(artworkSpy.mock.calls.length).toBe(initialArtworkRenderCount);
    } finally {
      artworkSpy.mockRestore();
    }
  });

  it('renders a track and forwards its press', () => {
    // Given a list containing one track
    let pressedTrackId = '';

    // When the track is pressed
    render(
      <TrackList
        tracks={[TRACK]}
        currentTrackId={null}
        isLoadingMore={false}
        hasMore={false}
        contentPaddingTop={0}
        onLoadMore={() => {}}
        onTrackPress={(track) => {
          pressedTrackId = track.id;
        }}
      />,
    );
    fireEvent.click(screen.getByText('Track One'));

    // Then the selected track is reported
    expect(pressedTrackId).toBe(TRACK.id);
    expect(screen.getByText('1:05')).toBeTruthy();
  });

  it('offers a play-next action for a non-current track', () => {
    // Given a current track and another track in the list
    let selectedTrackId = '';

    // When Play next is selected from the other track's menu
    render(
      <TrackList
        tracks={[TRACK]}
        currentTrackId="current-track"
        isLoadingMore={false}
        hasMore={false}
        contentPaddingTop={0}
        onTrackPress={() => {}}
        onPlayNext={(track) => {
          selectedTrackId = track.id;
        }}
      />,
    );
    fireEvent.click(screen.getByLabelText('Actions for Track One'));
    fireEvent.click(screen.getByText('Play next'));

    // Then the selected track is requested as the next track
    expect(selectedTrackId).toBe(TRACK.id);
  });

  it('hides the play-next action before a track starts playing', () => {
    // Given a track list with no current track

    // When the track list renders
    render(
      <TrackList
        tracks={[TRACK]}
        currentTrackId={null}
        isLoadingMore={false}
        hasMore={false}
        contentPaddingTop={0}
        onTrackPress={() => {}}
        onPlayNext={() => {}}
      />,
    );

    // Then no track action menu is shown
    expect(screen.queryByLabelText('Actions for Track One')).toBeNull();
  });

  it('centers the empty state when no tracks are found', () => {
    // Given an empty track list

    // When the list renders
    render(
      <TrackList
        tracks={[]}
        currentTrackId={null}
        isLoadingMore={false}
        hasMore={false}
        contentPaddingTop={0}
        onTrackPress={() => {}}
      />,
    );

    // Then the empty state fills and centers the list
    const emptyState = screen.getByTestId('empty-track-list');
    const computedStyle = getComputedStyle(emptyState);
    expect(computedStyle.flexGrow).toBe('1');
    expect(computedStyle.alignItems).toBe('center');
    expect(computedStyle.justifyContent).toBe('center');
  });

  it('offers the download action from the track menu', () => {
    // Given a track that is not downloaded
    let downloadCount = 0;

    // When the track action menu is opened and Download is pressed
    render(
      <TrackList
        tracks={[TRACK]}
        currentTrackId={null}
        isLoadingMore={false}
        hasMore={false}
        contentPaddingTop={0}
        onLoadMore={() => {}}
        onTrackPress={() => {}}
        downloadActions={{
          allowRemoveDownload: false,
          isDownloaded: () => false,
          isDownloading: () => false,
          onDownload: () => {
            downloadCount += 1;
          },
          onRemoveDownload: () => {},
        }}
      />,
    );
    fireEvent.click(screen.getByLabelText('Actions for Track One'));
    fireEvent.click(screen.getByText('Download'));

    // Then the track download is requested
    expect(downloadCount).toBe(1);
  });

  it('offers removal from the offline track menu', () => {
    // Given a downloaded track on the Offline screen
    let removeCount = 0;

    // When the track action menu is opened and removal is pressed
    render(
      <TrackList
        tracks={[TRACK]}
        currentTrackId={null}
        isLoadingMore={false}
        hasMore={false}
        contentPaddingTop={0}
        onLoadMore={() => {}}
        onTrackPress={() => {}}
        downloadActions={{
          allowRemoveDownload: true,
          isDownloaded: () => true,
          isDownloading: () => false,
          onDownload: () => {},
          onRemoveDownload: () => {
            removeCount += 1;
          },
        }}
      />,
    );
    fireEvent.click(screen.getByLabelText('Actions for Track One'));
    fireEvent.click(screen.getByText('Remove from downloads'));

    // Then the track is removed from offline downloads
    expect(removeCount).toBe(1);
  });

  it('forwards source collection actions to each track menu', () => {
    // Given one track and a collection action factory
    let selectedTrackId = '';

    // When the track menu action is selected
    render(
      <TrackList
        tracks={[TRACK]}
        currentTrackId={null}
        isLoadingMore={false}
        hasMore={false}
        contentPaddingTop={0}
        onTrackPress={() => {}}
        getTrackActions={(_track) => [
          {
            id: 'playlist-add',
            title: 'Add to playlist',
            onPress: (selectedTrack) => {
              selectedTrackId = selectedTrack.id;
            },
          },
        ]}
      />,
    );
    fireEvent.click(screen.getByLabelText('Actions for Track One'));
    fireEvent.click(screen.getByText('Add to playlist'));

    // Then the selected row is sent to the action
    expect(selectedTrackId).toBe(TRACK.id);
  });
});
