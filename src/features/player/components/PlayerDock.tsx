import {
  type ReactElement,
  useCallback,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from 'react';
import { useWindowDimensions } from 'react-native';

import { useSharedPlayerControls } from '@/features/player/player-context';
import {
  type DockedPlayer,
  dockPlayer,
  getDockedPlayer,
  subscribeToDockedPlayer,
} from '@/features/player/player-dock.store';
import { useDock } from '@/shared/layout/dock';
import { useWindowLayout } from '@/shared/layout/use-window-layout';
import { showNotice } from '@/shared/overlays/notice.store';
import type { Track } from '@/shared/types/track';

import { FullPlayer } from './FullPlayer';
import { withLivePlayback } from './live-player';
import { MiniPlayer } from './MiniPlayer';
import { NowPlayingPanel } from './NowPlayingPanel';
import { FAILURE_WORDS } from './playback-failure-words';
import type { PlayerPanel } from './player-layout';
import { miniPlayerFrame } from './small-player-frames';
import { upcomingTracksAfter } from './upcoming-tracks';
import { useLatest } from './use-latest';
import { usePlayerOpening } from './use-player-opening';

type PlayerDockProps = {
  /** Hides the mini player or side panel, for tabs that have no room for one. */
  readonly isMiniHidden?: boolean;
  /** Hears when the full player covers the app completely, and when it starts to leave. */
  readonly onOpenChange?: (isOpen: boolean) => void;
};

/** The app's one player. Lives in the shell, above every screen. */
export function PlayerDock({
  isMiniHidden = false,
  onOpenChange,
}: PlayerDockProps): ReactElement | null {
  const player = useDockedPlayer();
  return player === null ? null : (
    <DockedPlayerView player={player} isMiniHidden={isMiniHidden} onOpenChange={onOpenChange} />
  );
}

/** The controls handed over last, showing what plays now; nothing once playback is cleared. */
function useDockedPlayer(): DockedPlayer | null {
  const docked = useSyncExternalStore(subscribeToDockedPlayer, getDockedPlayer, getDockedPlayer);
  const live = useSharedPlayerControls();
  const hasTrack = live.currentTrack !== null;

  // Runs when the last song goes away, such as when its source is disconnected.
  useEffect(() => {
    if (!hasTrack) return;
    return () => dockPlayer(null);
  }, [hasTrack]);

  return useMemo(() => (docked === null ? null : withLivePlayback(docked, live)), [docked, live]);
}

type DockedPlayerViewProps = {
  readonly player: DockedPlayer;
  readonly isMiniHidden: boolean;
  readonly onOpenChange: PlayerDockProps['onOpenChange'];
};

function DockedPlayerView({
  player,
  isMiniHidden,
  onOpenChange,
}: DockedPlayerViewProps): ReactElement {
  const window = useWindowDimensions();
  const dock = useDock();
  const { windowClass } = useWindowLayout();
  const { openness, isFullShown, isSmallShown, open, close, swipeHandlers } = usePlayerOpening();
  const { track, queueTracks, playbackFailure = null, onSelectQueueTrack } = player;
  const [opened, setOpened] = useState<{ trackId: string; panel: PlayerPanel } | null>(null);
  // Lyrics and queue belong to the song they were opened for.
  const panel = opened?.trackId === track.id ? opened.panel : null;
  const upcomingTracks = useMemo(
    () => upcomingTracksAfter(track.id, queueTracks),
    [queueTracks, track.id],
  );
  const latestPlayer = useLatest(player);

  useEffect(() => {
    if (isSmallShown) return;
    onOpenChange?.(true);
    return () => onOpenChange?.(false);
  }, [isSmallShown, onOpenChange]);

  useEffect(() => {
    if (playbackFailure === null || isFullShown) return;
    showNotice({
      ...FAILURE_WORDS[playbackFailure],
      action: { label: 'Try again', onPress: () => latestPlayer.current.onPressPlayPause() },
    });
  }, [isFullShown, latestPlayer, playbackFailure]);

  const handleChangePanel = (nextPanel: PlayerPanel): void =>
    setOpened({ trackId: track.id, panel: nextPanel });
  const handleOpen = (nextPanel: PlayerPanel): void => {
    handleChangePanel(nextPanel);
    open();
  };
  const handleSelectTrack = useCallback(
    (selectedTrack: Track): void => {
      onSelectQueueTrack?.(selectedTrack);
      setOpened(null);
    },
    [onSelectQueueTrack],
  );

  return (
    <>
      {isSmallShown && !isMiniHidden ? (
        windowClass === 'large' ? (
          <NowPlayingPanel
            player={player}
            upcomingTracks={upcomingTracks}
            openness={openness}
            onOpen={handleOpen}
          />
        ) : (
          <MiniPlayer
            player={player}
            frame={miniPlayerFrame(window, dock)}
            openness={openness}
            onOpen={() => handleOpen(null)}
          />
        )
      ) : null}
      {isFullShown ? (
        <FullPlayer
          player={player}
          upcomingTracks={upcomingTracks}
          panel={panel}
          openness={openness}
          swipeHandlers={swipeHandlers}
          onChangePanel={handleChangePanel}
          onSelectTrack={handleSelectTrack}
          onClose={close}
        />
      ) : null}
    </>
  );
}
