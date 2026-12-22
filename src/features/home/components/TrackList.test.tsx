import { describe, expect, it, mock, spyOn } from 'bun:test';
import { fireEvent, render, screen } from '@testing-library/react';
import type { ComponentProps, ReactElement } from 'react';
import { Text } from 'react-native';

import { makeDownloadActions } from '@/features/offline/downloads.test-support';
import * as trackArtwork from '@/shared/components/TrackArtwork';
import * as windowLayout from '@/shared/layout/use-window-layout';
import { windowLayoutFor } from '@/shared/layout/window-layout';
import { makeTrack } from '@/shared/types/track.test-support';

import { TrackList } from './TrackList';

const TRACK = makeTrack();
const TRACKS = [TRACK];
const HALF_WIDTH = '[style*="width: 50%"]';
const NOTHING = (): void => {};

function makeList(overrides: Partial<ComponentProps<typeof TrackList>> = {}): ReactElement {
  return (
    <TrackList
      tracks={TRACKS}
      currentTrackId={null}
      isPlaying={false}
      isLoadingMore={false}
      hasMore={false}
      onTrackPress={NOTHING}
      {...overrides}
    />
  );
}

describe('TrackList', () => {
  it('limits the track render window', () => {
    // Given a large track list
    const tracks = Array.from({ length: 100 }, (_, index) =>
      makeTrack({ id: `track-${index}`, title: `Track ${index}` }),
    );

    // When the list is rendered
    render(makeList({ tracks }));

    // Then rows far below the first screen are not mounted
    expect(screen.getByText('Track 0')).toBeTruthy();
    expect(screen.queryByText('Track 40')).toBeNull();
  });

  it('keeps unchanged rows mounted when another track becomes current', () => {
    // Given a list with a stable track press handler
    const artworkSpy = spyOn(trackArtwork, 'TrackArtwork');
    const { rerender } = render(makeList());
    const initialArtworkRenderCount = artworkSpy.mock.calls.length;

    // When a different, non-visible track becomes current
    rerender(makeList({ currentTrackId: 'another-track', isPlaying: true }));

    // Then the unchanged row does not render again
    try {
      expect(initialArtworkRenderCount).toBeGreaterThan(0);
      expect(artworkSpy.mock.calls.length).toBe(initialArtworkRenderCount);
    } finally {
      artworkSpy.mockRestore();
    }
  });

  it('renders a track and forwards its press', () => {
    // Given a list containing one track
    const handleTrackPress = mock();
    render(makeList({ onTrackPress: handleTrackPress }));
    expect(screen.getByText('1:05')).toBeTruthy();

    // When the track is pressed
    fireEvent.click(screen.getByText('Track One'));

    // Then the selected track is reported
    expect(handleTrackPress).toHaveBeenCalledWith(TRACK);
  });

  it('marks the current song and whether it is playing', () => {
    // Given the current song is paused
    const { rerender } = render(makeList({ currentTrackId: TRACK.id }));
    expect(screen.getByLabelText('Paused')).toBeTruthy();

    // When it plays
    rerender(makeList({ currentTrackId: TRACK.id, isPlaying: true }));

    // Then its bars say so
    expect(screen.getByLabelText('Playing')).toBeTruthy();
  });

  it('leaves songs that are not current unmarked', () => {
    // Given another song is playing

    // When the list renders
    render(makeList({ currentTrackId: 'another-track', isPlaying: true }));

    // Then this song has no bars
    expect(screen.queryByLabelText('Playing')).toBeNull();
  });

  it('numbers the songs of an album', () => {
    // Given two songs of one album
    const tracks = [TRACK, makeTrack({ id: 'track-2', title: 'Track Two' })];

    // When the list is numbered
    render(makeList({ tracks, isNumbered: true }));

    // Then each song has its place
    expect(screen.getByText('1')).toBeTruthy();
    expect(screen.getByText('2')).toBeTruthy();
  });

  it('keeps an album in one column on a large screen', () => {
    // Given a large screen, where other lists have two columns
    const layoutSpy = spyOn(windowLayout, 'useWindowLayout').mockReturnValue(
      windowLayoutFor({ width: 1280 }),
    );
    const tracks = [TRACK, makeTrack({ id: 'track-2', title: 'Track Two' })];
    const { container, rerender } = render(makeList({ tracks }));
    expect(container.querySelectorAll(HALF_WIDTH)).toHaveLength(2);

    // When the list is numbered
    rerender(makeList({ tracks, isNumbered: true }));

    // Then its songs take the whole width
    expect(container.querySelectorAll(HALF_WIDTH)).toHaveLength(0);
    layoutSpy.mockRestore();
  });

  it('picks out the searched words', () => {
    // Given a search that matches part of a title

    // When the list shows the results
    render(makeList({ searchQuery: 'one' }));

    // Then the matching word stands on its own, as it was written
    expect(screen.getByText('One')).toBeTruthy();
  });

  it('opens a song’s menu from its three-dot button', () => {
    // Given another song is current
    const handlePlayNext = mock();
    render(makeList({ currentTrackId: 'current-track', onPlayNext: handlePlayNext }));

    // When Play next is chosen from the song's menu
    fireEvent.click(screen.getByLabelText('Actions for Track One'));
    fireEvent.click(screen.getByText('Play next'));

    // Then the song is asked to play next
    expect(handlePlayNext).toHaveBeenCalledWith(TRACK);
  });

  it('hides the three-dot button when a song’s menu would be empty', () => {
    // Given nothing plays, so nothing can play next

    // When the list renders
    render(makeList({ onPlayNext: NOTHING }));

    // Then there is no menu to open
    expect(screen.queryByLabelText('Actions for Track One')).toBeNull();
  });

  it('downloads the song whose menu was opened', () => {
    // Given two songs that are not downloaded
    const handleDownload = mock();
    const second = makeTrack({ id: 'track-2', title: 'Track Two' });
    render(
      makeList({
        tracks: [TRACK, second],
        downloadActions: makeDownloadActions({ onDownload: handleDownload }),
      }),
    );

    // When Download is chosen from the second one's menu
    fireEvent.click(screen.getByLabelText('Actions for Track Two'));
    fireEvent.click(screen.getByText('Download'));

    // Then that song downloads
    expect(handleDownload).toHaveBeenCalledWith(second);
  });

  it('shows the screen’s own header and message when there are no songs', () => {
    // Given no songs

    // When the list renders with a header and a message
    render(
      makeList({
        tracks: [],
        ListHeaderComponent: <Text>Songs</Text>,
        ListEmptyComponent: <Text>No songs found</Text>,
      }),
    );

    // Then both are shown
    expect(screen.getByText('Songs')).toBeTruthy();
    expect(screen.getByText('No songs found')).toBeTruthy();
  });

  it('shows that more songs are on their way', () => {
    // Given the next page is loading

    // When the list renders
    render(makeList({ isLoadingMore: true, hasMore: true }));

    // Then a spinner follows the songs
    expect(screen.getByRole('progressbar')).toBeTruthy();
  });
});
