import type { TrackDownloadAction } from '@/features/offline/offline.types';
import type { PlaybackFailure } from '@/lib/playback-failure';
import type { Track } from '@/shared/types/track';

import type { PlaybackMode } from './player.service';

/** What a screen hands over so the app's one player can show and control its music. */
export type DockedPlayer = {
  readonly track: Track;
  readonly isPlaying: boolean;
  readonly isBuffering?: boolean;
  readonly playbackFailure?: PlaybackFailure | null;
  readonly hasNext: boolean;
  readonly hasPrevious: boolean;
  /** Where the music was started, such as "Songs" or an album's name. */
  readonly sourceLabel?: string;
  readonly isLiked?: boolean;
  readonly playbackMode?: PlaybackMode;
  readonly onSeek: (seconds: number) => void;
  readonly onPressPlayPause: () => void;
  readonly onPressNext: () => void;
  readonly onPressPrevious: () => void;
  readonly onPressLike?: () => void;
  readonly onPressPlaybackMode?: () => void;
  readonly queueTracks?: readonly Track[];
  readonly onSelectQueueTrack?: (track: Track) => void;
  readonly onRemoveQueueTrack?: (track: Track) => void;
  readonly onReorderQueueTrack?: (track: Track, targetIndex: number) => void;
  readonly downloadAction?: TrackDownloadAction;
};

let docked: DockedPlayer | null = null;
const listeners = new Set<() => void>();

/**
 * Hands the app's one player the controls of the screen in view, so the same
 * player stays put while pages open and close beneath it.
 */
export function dockPlayer(player: DockedPlayer | null): void {
  docked = player;
  for (const listener of listeners) listener();
}

export function getDockedPlayer(): DockedPlayer | null {
  return docked;
}

export function subscribeToDockedPlayer(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
