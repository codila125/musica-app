import type { PlayerControls } from '@/features/player/player-context';
import type { DockedPlayer } from '@/features/player/player-dock.store';

type LivePlayback = Pick<
  PlayerControls,
  | 'currentTrack'
  | 'isPlaying'
  | 'isBuffering'
  | 'playbackFailure'
  | 'queueTracks'
  | 'hasNext'
  | 'hasPrevious'
>;

/**
 * Brings the controls a screen handed over up to date with what is playing now.
 * The screen may have closed since, so its own copy can be old.
 */
export function withLivePlayback(docked: DockedPlayer, live: LivePlayback): DockedPlayer {
  if (live.currentTrack === null) return docked;
  const isSameTrack = live.currentTrack.id === docked.track.id;
  return {
    ...docked,
    track: live.currentTrack,
    isPlaying: live.isPlaying,
    isBuffering: live.isBuffering,
    playbackFailure: live.playbackFailure,
    queueTracks: docked.queueTracks && live.queueTracks,
    hasNext: live.hasNext,
    hasPrevious: live.hasPrevious,
    // These act on the song the screen last knew about.
    isLiked: isSameTrack ? docked.isLiked : undefined,
    downloadAction: isSameTrack ? docked.downloadAction : undefined,
  };
}
