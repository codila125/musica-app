import { useCallback } from 'react';

import type { TrackRowHandlers } from '@/features/home/hooks/use-track-rows';
import type { BrowseTarget } from '@/features/library/browse-target';
import { type PlayerControls, usePlayerControls } from '@/features/player/hooks/use-player';
import { useRowPress } from '@/features/player/hooks/use-row-press';
import { useRandomQueue } from '@/shared/hooks/use-random-queue';
import type { Track } from '@/shared/types/track';
import { shuffle } from '@/shared/utils/shuffle';

import { type LibraryTrackActions, useLibraryTrackActions } from './use-library-track-actions';

type BrowsePlayerOptions = {
  readonly kind: 'album' | 'artist';
  readonly target: BrowseTarget | null;
  readonly tracks: readonly Track[];
  readonly isFocused: boolean;
};

export type BrowsePlayer = {
  readonly controls: PlayerControls;
  readonly trackActions: LibraryTrackActions;
  readonly rowHandlers: TrackRowHandlers;
  /** Whether one of the page's own songs is sounding. */
  readonly isPlayingHere: boolean;
  /** Starts the page's songs in order, or pauses and resumes the one that is current. */
  readonly togglePlay: () => void;
  readonly playShuffled: () => void;
};

/** Plays an album's or artist's songs as their own queue, in order or shuffled. */
export function useBrowsePlayer({
  kind,
  target,
  tracks,
  isFocused,
}: BrowsePlayerOptions): BrowsePlayer {
  const sourceKey = target === null ? null : `${kind}:${target.source}:${target.id}`;
  const trackActions = useLibraryTrackActions(target?.source ?? null, isFocused);
  const loadShuffled = useCallback(
    async (currentTrackId: string | null): Promise<readonly Track[]> => [
      ...shuffle(tracks.filter((track) => track.id !== currentTrackId)),
      // Last, so shuffling always moves on to another song.
      ...tracks.filter((track) => track.id === currentTrackId),
    ],
    [tracks],
  );
  const shuffled = useRandomQueue(sourceKey, loadShuffled);
  const controls = usePlayerControls(shuffled.tracks ?? tracks, sourceKey, {
    isFocused,
    isRandom: shuffled.tracks !== null,
  });
  const { currentTrack, toggleTrack, toggleCurrentTrack } = controls;
  const currentTrackId = currentTrack?.id ?? null;
  const isCurrentHere = tracks.some((track) => track.id === currentTrackId);
  const isPlayingHere = isCurrentHere && controls.isPlaying;

  const handlePressTrack = useRowPress(controls, shuffled.clear);
  const togglePlay = useCallback((): void => {
    if (isCurrentHere) {
      toggleCurrentTrack();
      return;
    }
    const [firstTrack] = tracks;
    if (firstTrack !== undefined) handlePressTrack(firstTrack);
  }, [handlePressTrack, isCurrentHere, toggleCurrentTrack, tracks]);
  const playShuffled = useCallback((): void => {
    shuffled.start({
      currentTrackId,
      play: (track) => {
        // The only song of the page is already playing; toggling would pause it.
        if (isPlayingHere && track.id === currentTrackId) return;
        toggleTrack(track);
      },
    });
  }, [currentTrackId, isPlayingHere, shuffled.start, toggleTrack]);

  return {
    controls,
    trackActions,
    rowHandlers: {
      currentTrackId,
      isPlaying: controls.isPlaying,
      onTrackPress: handlePressTrack,
      onPlayNext: controls.playTrackNext,
      downloadActions: trackActions.downloadActions,
      playlistActions: trackActions.playlistActions,
      getTrackActions: trackActions.getTrackActions,
    },
    isPlayingHere,
    togglePlay,
    playShuffled,
  };
}
