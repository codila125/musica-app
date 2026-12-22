import { LinearGradient } from 'expo-linear-gradient';
import { type ReactElement, useMemo, useState } from 'react';
import {
  type GestureResponderHandlers,
  StyleSheet,
  useWindowDimensions,
  View,
  type ViewStyle,
} from 'react-native';
import Animated, {
  type SharedValue,
  useAnimatedStyle,
  useReducedMotion,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTrackLyrics } from '@/features/player/hooks/use-track-lyrics';
import type { DockedPlayer } from '@/features/player/player-dock.store';
import { Surface } from '@/shared/components/Surface';
import { useTheme } from '@/shared/hooks/use-theme';
import { useDock } from '@/shared/layout/dock';
import { useWindowLayout } from '@/shared/layout/use-window-layout';
import type { WindowSize } from '@/shared/layout/window-layout';
import { Rise } from '@/shared/motion/Rise';
import type { Track } from '@/shared/types/track';

import { Glide } from './Glide';
import { LyricsPanel } from './LyricsPanel';
import { PlaybackControls } from './PlaybackControls';
import { PlaybackFailureNotice } from './PlaybackFailureNotice';
import { PlayerCover } from './PlayerCover';
import { PlayerHeader } from './PlayerHeader';
import { PlayerPart } from './PlayerPart';
import { PlayerPills } from './PlayerPills';
import { PlayerRecord } from './PlayerRecord';
import { HEADER_HEIGHT, isNarrow, type PlayerPanel, playerLayoutFor } from './player-layout';
import { QueuePanel } from './QueuePanel';
import { SeekCurve } from './SeekCurve';
import { SongTitle } from './SongTitle';
import { miniCoverFrame, panelCoverFrame } from './small-player-frames';

const NOTICE_MARGIN = 14;
const NOTICE_MAX_WIDTH = 440;
const PANEL_FADE_HEIGHT = 60;

type FullPlayerProps = {
  readonly player: DockedPlayer;
  readonly upcomingTracks: readonly Track[];
  readonly panel: PlayerPanel;
  readonly openness: SharedValue<number>;
  readonly swipeHandlers: GestureResponderHandlers;
  readonly onChangePanel: (panel: PlayerPanel) => void;
  readonly onSelectTrack: (track: Track) => void;
  readonly onClose: () => void;
};

/** The player over the whole screen: cover or panel above, the record and its controls below. */
export function FullPlayer({
  player,
  upcomingTracks,
  panel,
  openness,
  swipeHandlers,
  onChangePanel,
  onSelectTrack,
  onClose,
}: FullPlayerProps): ReactElement {
  const { window, measureProps } = useOverlaySize();
  const insets = useSafeAreaInsets();
  const dock = useDock();
  const { windowClass } = useWindowLayout();
  const isMotionReduced = useReducedMotion();
  const { layout, coverLayout } = useMemo(() => {
    const input = { window, insets, windowClass };
    return {
      layout: playerLayoutFor({ ...input, panel }),
      coverLayout: playerLayoutFor({ ...input, panel: null }),
    };
  }, [insets, panel, window, windowClass]);
  const isPhone = windowClass === 'phone';
  const { track, playbackFailure } = player;

  const fading = useAnimatedStyle(() => ({ opacity: isMotionReduced ? openness.get() : 1 }));
  const page = useAnimatedStyle(() => ({ opacity: openness.get() }));
  const { title, controls } = layout;

  return (
    <Animated.View
      testID="full-player"
      accessibilityViewIsModal
      {...measureProps}
      style={[StyleSheet.absoluteFill, fading]}
    >
      <Animated.View style={[StyleSheet.absoluteFill, page]}>
        <Surface material="cloth" style={StyleSheet.absoluteFill} />
      </Animated.View>
      <PlayerRecord
        width={window.width}
        height={window.height - coverLayout.horizonTop}
        top={layout.horizonTop}
        restingTop={isPhone ? window.height - dock.nav : window.height}
        isPlaying={player.isPlaying}
        openness={openness}
      />
      {panel === null ? null : (
        <PlayerPart openness={openness} order={1} style={[styles.panel, layout.panel]}>
          <OpenPanel
            key={panel}
            panel={panel}
            player={player}
            upcomingTracks={upcomingTracks}
            onSelectTrack={onSelectTrack}
            lyricsLook={layout.lyrics}
            padding={layout.panelPadding}
            isBeside={!isPhone}
          />
        </PlayerPart>
      )}
      <View
        testID="player-swipe-area"
        {...swipeHandlers}
        style={[styles.swipeArea, { height: layout.headerTop + HEADER_HEIGHT }]}
      >
        <PlayerPart openness={openness} order={0} style={{ marginTop: layout.headerTop }}>
          <PlayerHeader
            panel={panel}
            sourceLabel={player.sourceLabel}
            padding={layout.headerPadding}
            onClose={onClose}
          />
        </PlayerPart>
      </View>
      <View {...swipeHandlers} style={songAreaStyle(layout.cover, title)} />
      <PlayerPart
        openness={openness}
        order={1}
        style={[
          styles.panel,
          { left: title.left, top: title.top, width: title.width, height: title.height },
        ]}
      >
        <Rise key={String(title.isCompact)} style={styles.fill}>
          <SongTitle player={player} isCompact={title.isCompact} lines={title.lines} />
        </Rise>
      </PlayerPart>
      <PlayerCover
        track={track}
        isPlaying={player.isPlaying}
        openness={openness}
        origin={
          windowClass === 'large'
            ? panelCoverFrame(window, insets.top)
            : miniCoverFrame(window, dock)
        }
        frame={layout.cover}
        pictureSize={coverLayout.cover.size}
      />
      <PlayerPart openness={openness} order={1} style={styles.layer}>
        <Glide top={layout.horizonTop}>
          <SeekCurve
            width={window.width}
            curve={layout.seek}
            times={layout.times}
            trackId={track.id}
            onSeek={player.onSeek}
          />
        </Glide>
      </PlayerPart>
      <PlayerPart openness={openness} order={2} style={styles.layer}>
        <Glide top={layout.horizonTop + controls.dropFromRim}>
          <View style={{ marginLeft: controls.left, width: controls.width }}>
            <PlaybackControls
              player={player}
              discSize={controls.discSize}
              skipGlyphSize={40}
              sideGlyphSize={26}
              color="onRecord"
            />
          </View>
        </Glide>
      </PlayerPart>
      <PlayerPart
        openness={openness}
        order={3}
        style={[
          styles.pills,
          isPhone ? styles.phonePills : { left: controls.left, width: controls.width },
          { bottom: layout.pillsBottom },
        ]}
      >
        <PlayerPills
          player={player}
          panel={panel}
          onChangePanel={onChangePanel}
          isTight={isNarrow(window.width)}
        />
      </PlayerPart>
      {playbackFailure ? (
        <View
          pointerEvents="box-none"
          style={[styles.notice, { top: layout.headerTop + HEADER_HEIGHT + 2 }]}
        >
          <Rise distance={-14} style={styles.noticeCard}>
            <PlaybackFailureNotice
              failure={playbackFailure}
              isTight={isNarrow(window.width)}
              onRetry={player.onPressPlayPause}
            />
          </Rise>
        </View>
      ) : null}
    </Animated.View>
  );
}

type OpenPanelProps = Pick<FullPlayerProps, 'player' | 'upcomingTracks' | 'onSelectTrack'> & {
  readonly panel: Exclude<PlayerPanel, null>;
  readonly lyricsLook: Parameters<typeof LyricsPanel>[0]['look'];
  readonly padding: number;
  readonly isBeside: boolean;
};

/** The lyrics or the queue, fading out above the record. */
function OpenPanel({
  panel,
  player,
  upcomingTracks,
  onSelectTrack,
  lyricsLook,
  padding,
  isBeside,
}: OpenPanelProps): ReactElement {
  const { background } = useTheme();
  const lyrics = useTrackLyrics(player.track, { isEnabled: panel === 'lyrics' });
  return (
    <Rise distance={24} style={styles.fill}>
      {panel === 'lyrics' ? (
        <LyricsPanel lyrics={lyrics} look={lyricsLook} padding={padding} isBeside={isBeside} />
      ) : (
        <QueuePanel
          tracks={upcomingTracks}
          isBeside={isBeside}
          onSelectTrack={onSelectTrack}
          onRemoveTrack={player.onRemoveQueueTrack}
          onReorderTrack={player.onReorderQueueTrack}
        />
      )}
      <LinearGradient
        pointerEvents="none"
        colors={[`${background}00`, background]}
        style={styles.panelFade}
      />
    </Rise>
  );
}

type OverlaySize = {
  readonly window: WindowSize;
  readonly measureProps: Pick<React.ComponentProps<typeof View>, 'onLayout'>;
};

/** The size of the player itself: a window can report less than it draws behind its system bars. */
function useOverlaySize(): OverlaySize {
  const { width, height } = useWindowDimensions();
  const [measured, setMeasured] = useState<WindowSize | null>(null);
  const window = useMemo(() => measured ?? { width, height }, [height, measured, width]);
  return {
    window,
    measureProps: {
      onLayout: ({ nativeEvent: { layout } }) => {
        if (layout.width === window.width && layout.height === window.height) return;
        setMeasured({ width: layout.width, height: layout.height });
      },
    },
  };
}

type Box = { readonly left: number; readonly top: number };

/** Covers the picture and the name under or beside it, so either can be swiped down. */
function songAreaStyle(
  cover: Box & { readonly size: number },
  title: Box & { readonly width: number; readonly height: number },
): ViewStyle {
  const right = Math.max(cover.left + cover.size, title.left + title.width);
  const bottom = Math.max(cover.top + cover.size, title.top + title.height);
  return {
    position: 'absolute',
    left: cover.left,
    top: cover.top,
    width: right - cover.left,
    height: bottom - cover.top,
  };
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
  },
  layer: {
    ...StyleSheet.absoluteFill,
  },
  panel: {
    position: 'absolute',
  },
  panelFade: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: PANEL_FADE_HEIGHT,
  },
  swipeArea: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
  pills: {
    position: 'absolute',
  },
  phonePills: {
    left: 20,
    right: 20,
  },
  notice: {
    position: 'absolute',
    left: NOTICE_MARGIN,
    right: NOTICE_MARGIN,
    alignItems: 'center',
  },
  noticeCard: {
    width: '100%',
    maxWidth: NOTICE_MAX_WIDTH,
  },
});
