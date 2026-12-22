import { describe, expect, it } from 'bun:test';

import { makeDownloadActions } from '@/features/offline/downloads.test-support';
import { makeTrack } from '@/shared/types/track.test-support';

import {
  type TrackMenuAction,
  type TrackMenuSources,
  type TrackPlaylistActions,
  trackMenuEntries,
} from './track-menu-entries';

const TRACK = makeTrack();
const NOTHING = (): void => {};

const FAVORITE: TrackMenuAction = {
  id: 'favorite',
  title: 'Add to Favorites',
  glyph: 'favorite',
  onPress: NOTHING,
};
const REMOVE: TrackMenuAction = {
  id: 'remove',
  title: 'Remove from playlist',
  glyph: 'playlist-remove',
  isDestructive: true,
  onPress: NOTHING,
};
const NO_PLAYLISTS: TrackPlaylistActions = {
  playlists: [],
  isLoading: false,
  onAddToPlaylist: NOTHING,
};

function titles(sources: Partial<TrackMenuSources>): readonly string[] {
  return trackMenuEntries(TRACK, { currentTrackId: null, ...sources }).map(({ title }) => title);
}

describe('trackMenuEntries', () => {
  it('keeps the order of the design, with what deletes at the end', () => {
    // Given a song that can do everything while another one plays
    const sources: TrackMenuSources = {
      currentTrackId: 'another-track',
      onPlayNext: NOTHING,
      downloadActions: makeDownloadActions(),
      playlistActions: { ...NO_PLAYLISTS, onCreatePlaylist: async () => true },
      getTrackActions: () => [REMOVE, FAVORITE],
    };

    // When its menu is made
    const menu = titles(sources);

    // Then removing comes last
    expect(menu).toEqual([
      'Play next',
      'Add to playlist',
      'Add to Favorites',
      'Download',
      'Remove from playlist',
    ]);
  });

  it('offers Play next only while another song is current', () => {
    // Given a song that can be played next
    const sources = { onPlayNext: NOTHING };

    // When nothing plays, and when the song itself plays
    const menus = [titles(sources), titles({ ...sources, currentTrackId: TRACK.id })];

    // Then neither menu offers it
    expect(menus).toEqual([[], []]);
  });

  it('leaves out playlists when there are none and none can be made', () => {
    // Given a source without playlists
    const sources = { playlistActions: NO_PLAYLISTS };

    // When its menu is made
    const menu = titles(sources);

    // Then there is nothing to add to
    expect(menu).toEqual([]);
  });
});
