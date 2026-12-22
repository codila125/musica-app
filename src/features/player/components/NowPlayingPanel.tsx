import type { ReactElement } from 'react';
import { FlatList, type ListRenderItem, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { type SharedValue, useAnimatedStyle } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { DockedPlayer } from '@/features/player/player-dock.store';
import { RecordDisc } from '@/shared/components/RecordDisc';
import { Surface } from '@/shared/components/Surface';
import { ThemedText } from '@/shared/components/ThemedText';
import { PLAYER_PANEL_GAP, PLAYER_PANEL_WIDTH } from '@/shared/layout/window-layout';
import { PressScale } from '@/shared/motion/PressScale';
import type { Track } from '@/shared/types/track';

import { LikeButton } from './LikeButton';
import { PlaybackControls } from './PlaybackControls';
import { PlayerPills } from './PlayerPills';
import type { PlayerPanel } from './player-layout';
import { QueueSong } from './QueueSong';
import { SeekLine } from './SeekLine';
import {
  PANEL_DISC_SIZE,
  PANEL_DISC_TOP,
  PANEL_LABEL_RATIO,
  PANEL_PADDING,
  playerPanelTop,
} from './small-player-frames';
import { Turning } from './Turning';

const ROW_HEIGHT = 54;
const CONTENT_WIDTH = PLAYER_PANEL_WIDTH - PANEL_PADDING * 2;

type NowPlayingPanelProps = {
  readonly player: DockedPlayer;
  readonly upcomingTracks: readonly Track[];
  readonly openness: SharedValue<number>;
  readonly onOpen: (panel: PlayerPanel) => void;
};

/** The always-open player at the right of large screens. Its record opens the full one. */
export function NowPlayingPanel({
  player,
  upcomingTracks,
  openness,
  onOpen,
}: NowPlayingPanelProps): ReactElement {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { track, isPlaying, isLiked, onPressLike, onSelectQueueTrack } = player;
  const leaving = useAnimatedStyle(() => ({ opacity: Math.max(0, 1 - openness.get() * 2) }));

  const renderItem: ListRenderItem<Track> = ({ item }) => (
    <PressScale
      accessibilityLabel={`Play ${item.title}`}
      onPress={() => onSelectQueueTrack?.(item)}
      style={styles.row}
    >
      <QueueSong track={item} coverSize={40} />
    </PressScale>
  );

  return (
    <Animated.View
      testID="now-playing-panel"
      style={[
        styles.panel,
        { top: playerPanelTop(insets.top), bottom: insets.bottom + PLAYER_PANEL_GAP },
        leaving,
      ]}
    >
      <Surface material="surface" style={styles.surface}>
        <PressScale
          accessibilityLabel="Open player"
          onPress={() => onOpen(null)}
          style={styles.record}
        >
          <Turning isTurning={isPlaying}>
            <RecordDisc
              size={PANEL_DISC_SIZE}
              artworkUrl={track.artworkUrl}
              labelRatio={PANEL_LABEL_RATIO}
            />
          </Turning>
        </PressScale>
        <View style={styles.title}>
          <View style={styles.words}>
            <ThemedText type="sheetTitle" numberOfLines={1} style={styles.name}>
              {track.title}
            </ThemedText>
            {track.artist ? (
              <ThemedText themeColor="textSecondary" numberOfLines={1}>
                {track.artist}
              </ThemedText>
            ) : null}
          </View>
          {isLiked !== undefined && onPressLike ? (
            <View style={styles.heart}>
              <LikeButton key={track.id} isLiked={isLiked} size={27} onPress={onPressLike} />
            </View>
          ) : null}
        </View>
        <SeekLine
          left={width - PLAYER_PANEL_GAP - PLAYER_PANEL_WIDTH + PANEL_PADDING}
          width={CONTENT_WIDTH}
          trackId={track.id}
          onSeek={player.onSeek}
        />
        <View style={styles.controls}>
          <PlaybackControls
            player={player}
            discSize={68}
            skipGlyphSize={34}
            sideGlyphSize={24}
            color="text"
          />
        </View>
        <PlayerPills player={player} panel={null} onChangePanel={onOpen} isTight />
        {upcomingTracks.length > 0 ? (
          <>
            <ThemedText accessibilityRole="header" style={styles.nextUp}>
              Next up
            </ThemedText>
            <FlatList
              data={upcomingTracks}
              keyExtractor={(item) => item.playlistEntryId ?? item.id}
              renderItem={renderItem}
              getItemLayout={(_data, index) => ({
                length: ROW_HEIGHT,
                offset: ROW_HEIGHT * index,
                index,
              })}
              initialNumToRender={4}
              windowSize={3}
              showsVerticalScrollIndicator={false}
              style={styles.list}
            />
          </>
        ) : null}
      </Surface>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  panel: {
    position: 'absolute',
    right: PLAYER_PANEL_GAP,
    width: PLAYER_PANEL_WIDTH,
  },
  surface: {
    flex: 1,
    paddingHorizontal: PANEL_PADDING,
    borderRadius: 30,
  },
  record: {
    marginTop: PANEL_DISC_TOP,
    marginBottom: 18,
    alignSelf: 'center',
    borderRadius: PANEL_DISC_SIZE / 2,
  },
  title: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 12,
  },
  words: {
    flex: 1,
  },
  name: {
    fontSize: 24,
    lineHeight: 31,
    letterSpacing: -0.6,
  },
  heart: {
    marginRight: -8,
  },
  controls: {
    marginTop: 12,
    marginBottom: 16,
  },
  nextUp: {
    marginTop: 20,
    marginBottom: 6,
    fontSize: 16,
    fontWeight: 600,
  },
  list: {
    flex: 1,
  },
  row: {
    height: ROW_HEIGHT,
    justifyContent: 'center',
  },
});
