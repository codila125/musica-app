import type { ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  type SharedValue,
  useAnimatedStyle,
  useReducedMotion,
} from 'react-native-reanimated';

import type { DockedPlayer } from '@/features/player/player-dock.store';
import { IconButton, TAP_SIZE } from '@/shared/components/IconButton';
import { Surface } from '@/shared/components/Surface';
import { ThemedText } from '@/shared/components/ThemedText';
import { TrackArtwork } from '@/shared/components/TrackArtwork';
import { useTheme } from '@/shared/hooks/use-theme';
import { MINI_PLAYER_HEIGHT } from '@/shared/layout/dock';
import { PressScale } from '@/shared/motion/PressScale';

import { PlayPauseGlyph } from './PlayPauseGlyph';
import { ProgressRing, RING_SIZE } from './ProgressRing';
import { MINI_COVER_SIZE, MINI_PADDING, type MiniPlayerFrame } from './small-player-frames';

type MiniPlayerProps = {
  readonly player: DockedPlayer;
  readonly frame: MiniPlayerFrame;
  readonly openness: SharedValue<number>;
  readonly onOpen: () => void;
};

/** The floating pill above the nav. Its round cover grows into the full player's. */
export function MiniPlayer({ player, frame, openness, onOpen }: MiniPlayerProps): ReactElement {
  const theme = useTheme();
  const isMotionReduced = useReducedMotion();
  const { track, isPlaying } = player;
  const leaving = useAnimatedStyle(() => ({
    opacity: Math.max(0, 1 - openness.get() * 3),
    transform: [{ translateY: isMotionReduced ? 0 : openness.get() * -60 }],
  }));
  return (
    <Animated.View
      testID="mini-player"
      style={[
        styles.pill,
        { left: frame.left, bottom: frame.bottom, width: frame.width },
        { boxShadow: `0px 8px 24px ${theme.shadow}` },
        leaving,
      ]}
    >
      <Surface material="surface" style={styles.surface}>
        <PressScale
          accessibilityLabel="Open player"
          accessibilityValue={{ text: [track.title, track.artist].filter(Boolean).join(', ') }}
          onPress={onOpen}
          style={styles.song}
        >
          <View style={styles.ring}>
            <ProgressRing />
            <TrackArtwork track={track} size={MINI_COVER_SIZE} radius={MINI_COVER_SIZE / 2} />
          </View>
          <View style={styles.words}>
            <ThemedText type="name" numberOfLines={1}>
              {track.title}
            </ThemedText>
            {track.artist ? (
              <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
                {track.artist}
              </ThemedText>
            ) : null}
          </View>
        </PressScale>
        <PressScale
          accessibilityLabel={isPlaying ? 'Pause' : 'Play'}
          onPress={player.onPressPlayPause}
          style={styles.playPause}
        >
          <PlayPauseGlyph isPlaying={isPlaying} size={28} color="text" />
        </PressScale>
        <IconButton
          glyph="next"
          label="Next track"
          glyphSize={26}
          isDisabled={!player.hasNext}
          onPress={player.onPressNext}
        />
      </Surface>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  pill: {
    position: 'absolute',
    height: MINI_PLAYER_HEIGHT,
    borderRadius: MINI_PLAYER_HEIGHT / 2,
  },
  surface: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: MINI_PADDING,
    paddingRight: 10,
    borderRadius: MINI_PLAYER_HEIGHT / 2,
  },
  song: {
    flex: 1,
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  ring: {
    width: RING_SIZE,
    height: RING_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  words: {
    flex: 1,
  },
  playPause: {
    width: TAP_SIZE,
    height: TAP_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
