import type { PlayerControls } from '@/features/player/hooks/use-player';

export function makePlayerControls(overrides: Partial<PlayerControls> = {}): PlayerControls {
  return {
    currentTrack: null,
    isPlaying: false,
    queueTracks: [],
    hasNext: false,
    hasPrevious: false,
    playbackMode: 'normal',
    seekTo: () => {},
    toggleCurrentTrack: () => {},
    cyclePlaybackMode: () => {},
    toggleTrack: () => {},
    playTrackNext: () => {},
    removeQueueTrack: () => {},
    reorderQueueTrack: () => {},
    playNext: () => {},
    playPrevious: () => {},
    ...overrides,
  };
}
