import type { ReactElement } from 'react';
import type { LibraryTrackActions } from '@/features/library/hooks/use-library-track-actions';
import { PlayerBarController } from '@/features/player/components/PlayerBarController';
import type { PlayerControls } from '@/features/player/hooks/use-player';

type LibraryPlayerBarProps = {
  readonly controls: PlayerControls;
  readonly trackActions: LibraryTrackActions;
  readonly isFocused: boolean;
  /** What the player says this screen's music is playing from. */
  readonly sourceLabel: string;
};

/** Hands a library screen's controls to the player once something plays. */
export function LibraryPlayerBar({
  controls,
  trackActions,
  isFocused,
  sourceLabel,
}: LibraryPlayerBarProps): ReactElement | null {
  const { currentTrack } = controls;
  if (currentTrack === null) return null;
  return (
    <PlayerBarController
      isFocused={isFocused}
      sourceLabel={sourceLabel}
      track={currentTrack}
      isPlaying={controls.isPlaying}
      isBuffering={controls.isBuffering}
      playbackFailure={controls.playbackFailure}
      hasNext={controls.hasNext}
      hasPrevious={controls.hasPrevious}
      isLiked={trackActions.favoriteTrackIds.has(currentTrack.id)}
      playbackMode={controls.playbackMode}
      onSeek={controls.seekTo}
      onPressPlayPause={controls.toggleCurrentTrack}
      onPressNext={controls.playNext}
      onPressPrevious={controls.playPrevious}
      onPressLike={() => trackActions.toggleFavorite(currentTrack)}
      onPressPlaybackMode={controls.cyclePlaybackMode}
      queueTracks={controls.queueTracks}
      onSelectQueueTrack={controls.selectQueueTrack}
      onRemoveQueueTrack={controls.removeQueueTrack}
      onReorderQueueTrack={controls.reorderQueueTrack}
      downloadAction={trackActions.downloadActionFor(currentTrack)}
    />
  );
}
