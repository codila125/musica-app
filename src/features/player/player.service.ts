export type PlaybackState = {
  readonly currentTrackId: string | null;
  readonly isPlaying: boolean;
};

export type PlaybackAction = 'play' | 'pause' | 'replace';

/** What tapping `trackId` should do, given what is currently loaded. */
export function nextPlaybackAction(state: PlaybackState, trackId: string): PlaybackAction {
  if (state.currentTrackId !== trackId) return 'replace';
  return state.isPlaying ? 'pause' : 'play';
}
