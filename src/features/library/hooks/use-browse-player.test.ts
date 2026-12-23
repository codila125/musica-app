import { afterAll, beforeEach, describe, expect, it, mock, spyOn } from 'bun:test';

import { makePlayerControls } from '@/features/player/hooks/player-controls.test-support';
import * as playerHook from '@/features/player/hooks/use-player';
import * as playlistCollectionsHook from '@/features/playlists/hooks/use-playlist-collections';
import { makeCollections } from '@/features/playlists/playlist-collections.test-support';
import { actAsync, renderHookAct } from '@/lib/react.test-support';
import type { Track } from '@/shared/types/track';
import { makeTrack } from '@/shared/types/track.test-support';

import { type BrowsePlayer, useBrowsePlayer } from './use-browse-player';

const TRACKS = ['a', 'b', 'c'].map((id) => makeTrack({ id }));
const TARGET = { source: 'jellyfin', id: 'album-1', name: 'Blue' } as const;

const toggleTrack = mock();
const toggleCurrentTrack = mock();
let playing: { readonly currentTrack: Track | null; readonly isPlaying: boolean };
let queue: readonly Track[] = [];

const playerSpy = spyOn(playerHook, 'usePlayerControls').mockImplementation((tracks) => {
  queue = tracks;
  return makePlayerControls({ ...playing, toggleTrack, toggleCurrentTrack });
});
const collectionsSpy = spyOn(playlistCollectionsHook, 'usePlaylistCollections').mockImplementation(
  () => makeCollections(),
);

beforeEach(() => {
  toggleTrack.mockClear();
  toggleCurrentTrack.mockClear();
  playing = { currentTrack: null, isPlaying: false };
});

afterAll(() => {
  playerSpy.mockRestore();
  collectionsSpy.mockRestore();
});

async function renderPlayer(
  tracks: readonly Track[] = TRACKS,
): Promise<{ readonly current: BrowsePlayer }> {
  const { result } = await renderHookAct(() =>
    useBrowsePlayer({ kind: 'album', target: TARGET, tracks, isFocused: true }),
  );
  return result;
}

function sortedIds(tracks: readonly Track[]): readonly string[] {
  return tracks.map((track) => track.id).sort();
}

describe('useBrowsePlayer', () => {
  it('starts from the first song when nothing here is current', async () => {
    // Given a song from elsewhere is playing
    playing = { currentTrack: makeTrack({ id: 'elsewhere' }), isPlaying: true };
    const player = await renderPlayer();

    // When play is pressed
    await actAsync(() => player.current.togglePlay());

    // Then the first song plays
    expect(player.current.isPlayingHere).toBe(false);
    expect(toggleTrack).toHaveBeenCalledWith(TRACKS[0]);
  });

  it('pauses the song of this page that is playing', async () => {
    // Given the second song is playing
    playing = { currentTrack: makeTrack({ id: 'b' }), isPlaying: true };
    const player = await renderPlayer();

    // When play is pressed
    await actAsync(() => player.current.togglePlay());

    // Then that song pauses instead of the first one starting
    expect(player.current.isPlayingHere).toBe(true);
    expect(toggleCurrentTrack).toHaveBeenCalledTimes(1);
    expect(toggleTrack).not.toHaveBeenCalled();
  });

  it('shuffles every song into the queue and moves on from the current one', async () => {
    // Given the first song is playing
    playing = { currentTrack: makeTrack({ id: 'a' }), isPlaying: true };
    const player = await renderPlayer();

    // When shuffle is pressed
    await actAsync(() => player.current.playShuffled());

    // Then the queue has all the songs, starts with the one now played and ends with the current one
    expect(sortedIds(queue)).toEqual(['a', 'b', 'c']);
    expect(queue.at(-1)?.id).toBe('a');
    expect(toggleTrack).toHaveBeenCalledWith(queue[0]);
  });

  it('keeps the only song playing when shuffled', async () => {
    // Given a page whose only song is playing
    playing = { currentTrack: makeTrack({ id: 'a' }), isPlaying: true };
    const player = await renderPlayer([makeTrack({ id: 'a' })]);

    // When shuffle is pressed
    await actAsync(() => player.current.playShuffled());

    // Then it is not paused
    expect(toggleTrack).not.toHaveBeenCalled();
  });

  it('returns to the listed order when a song is pressed', async () => {
    // Given the songs were shuffled
    const player = await renderPlayer();
    await actAsync(() => player.current.playShuffled());

    // When a song is pressed in the list
    await actAsync(() => player.current.rowHandlers.onTrackPress(makeTrack({ id: 'b' })));

    // Then the queue follows the list again
    expect(queue).toBe(TRACKS);
  });

  it('keeps the shuffled queue when the playing song is pressed to pause it', async () => {
    // Given the shuffled songs of the page with b playing
    playing = { currentTrack: makeTrack({ id: 'b' }), isPlaying: true };
    const player = await renderPlayer();
    await actAsync(() => player.current.playShuffled());
    const shuffled = queue;

    // When its row is pressed
    await actAsync(() => player.current.rowHandlers.onTrackPress(makeTrack({ id: 'b' })));

    // Then the queue stays as it was shuffled
    expect(queue).toBe(shuffled);
  });
});
