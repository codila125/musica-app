import { spyOn } from 'bun:test';
import type { PlayerControls } from '@/features/player/hooks/use-player';
import * as playerHook from '@/features/player/hooks/use-player';
import type { Track } from '@/shared/types/track';

export function makePlayerControls(overrides: Partial<PlayerControls> = {}): PlayerControls {
  return {
    currentTrack: null,
    isPlaying: false,
    isBuffering: false,
    playbackFailure: null,
    queueTracks: [],
    hasNext: false,
    hasPrevious: false,
    playbackMode: 'normal',
    seekTo: () => {},
    toggleCurrentTrack: () => {},
    cyclePlaybackMode: () => {},
    toggleTrack: () => {},
    selectQueueTrack: () => {},
    playTrackNext: () => {},
    removeQueueTrack: () => {},
    reorderQueueTrack: () => {},
    playNext: () => {},
    playPrevious: () => {},
    ...overrides,
  };
}

type RecordedPlayerControls = {
  toggledTrack: Track | undefined;
  registeredQueue: { readonly tracks: readonly Track[]; readonly sourceKey: unknown } | undefined;
};

/** Stubs `usePlayerControls`, noting the queue a screen registers and the track it toggles. */
export function recordPlayerControls(): {
  readonly spy: ReturnType<typeof spyOn<typeof playerHook, 'usePlayerControls'>>;
  readonly recorded: RecordedPlayerControls;
  readonly reset: () => void;
} {
  const recorded: RecordedPlayerControls = { toggledTrack: undefined, registeredQueue: undefined };
  const spy = spyOn(playerHook, 'usePlayerControls').mockImplementation((tracks, sourceKey) => {
    recorded.registeredQueue = { tracks, sourceKey };
    return makePlayerControls({
      toggleTrack: (track) => {
        recorded.toggledTrack = track;
      },
    });
  });
  const reset = (): void => {
    recorded.toggledTrack = undefined;
    recorded.registeredQueue = undefined;
  };
  return { spy, recorded, reset };
}
