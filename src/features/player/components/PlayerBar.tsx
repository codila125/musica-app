import Slider from '@expo/ui/community/slider';
import { GlassView } from 'expo-glass-effect';
import { SymbolView } from 'expo-symbols';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/shared/components/ThemedText';
import { TrackArtwork } from '@/shared/components/TrackArtwork';
import { useTheme } from '@/shared/hooks/use-theme';
import { HAS_NATIVE_GLASS_EFFECT, Spacing } from '@/shared/theme';
import type { Track } from '@/shared/types/track';
import { formatDuration } from '@/shared/utils/format-duration';

export type PlayerBarProps = {
  readonly track: Track;
  readonly isPlaying: boolean;
  readonly currentTime: number;
  readonly duration: number;
  readonly hasNext: boolean;
  readonly hasPrevious: boolean;
  readonly onSeek: (seconds: number) => void;
  readonly onPressPlayPause: () => void;
  readonly onPressNext: () => void;
  readonly onPressPrevious: () => void;
};

export function PlayerBar({
  track,
  isPlaying,
  currentTime,
  duration,
  hasNext,
  hasPrevious,
  onSeek,
  onPressPlayPause,
  onPressNext,
  onPressPrevious,
}: PlayerBarProps) {
  const theme = useTheme();

  return (
    <GlassView
      style={[styles.bar, !HAS_NATIVE_GLASS_EFFECT && { backgroundColor: theme.backgroundElement }]}
      glassEffectStyle="regular"
    >
      <View style={styles.content}>
        <TrackArtwork track={track} />
        <View style={styles.title}>
          <ThemedText type="smallBold" numberOfLines={1}>
            {track.title}
          </ThemedText>
        </View>
        <View style={styles.controls}>
          <Pressable
            onPress={onPressPrevious}
            disabled={!hasPrevious}
            hitSlop={Spacing.two}
            accessibilityRole="button"
            accessibilityLabel="Previous track"
          >
            <SymbolView
              name={{ ios: 'backward.fill', android: 'skip_previous', web: 'skip_previous' }}
              size={20}
              tintColor={hasPrevious ? theme.text : theme.textSecondary}
            />
          </Pressable>

          <Pressable
            onPress={onPressPlayPause}
            hitSlop={Spacing.two}
            accessibilityRole="button"
            accessibilityLabel={isPlaying ? 'Pause' : 'Play'}
          >
            <SymbolView
              name={{
                ios: isPlaying ? 'pause.fill' : 'play.fill',
                android: isPlaying ? 'pause' : 'play_arrow',
                web: isPlaying ? 'pause' : 'play_arrow',
              }}
              size={22}
              tintColor={theme.text}
            />
          </Pressable>

          <Pressable
            onPress={onPressNext}
            disabled={!hasNext}
            hitSlop={Spacing.two}
            accessibilityRole="button"
            accessibilityLabel="Next track"
          >
            <SymbolView
              name={{ ios: 'forward.fill', android: 'skip_next', web: 'skip_next' }}
              size={20}
              tintColor={hasNext ? theme.text : theme.textSecondary}
            />
          </Pressable>
        </View>
      </View>
      <View accessible accessibilityLabel="Playback progress" style={styles.progress}>
        <ThemedText type="small" themeColor="textSecondary">
          {formatDuration(currentTime * 1000)}
        </ThemedText>
        <Slider
          value={currentTime}
          minimumValue={0}
          maximumValue={Math.max(duration, 1)}
          disabled={duration <= 0}
          minimumTrackTintColor={theme.text}
          maximumTrackTintColor={theme.textSecondary}
          thumbTintColor={theme.text}
          onValueChange={onSeek}
          style={styles.slider}
        />
        <ThemedText type="small" themeColor="textSecondary">
          {formatDuration(duration * 1000)}
        </ThemedText>
      </View>
    </GlassView>
  );
}

const styles = StyleSheet.create({
  // Mirrors the track row exactly: same cover size, gap and vertical padding,
  // so the bar reads as one more row sitting on the tab bar.
  bar: {
    gap: Spacing.one,
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.three,
    borderRadius: Spacing.four,
    overflow: 'hidden',
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
  title: {
    flex: 1,
  },
  controls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
  progress: {
    flexDirection: 'row',
    alignSelf: 'stretch',
    alignItems: 'center',
    gap: Spacing.one,
    minHeight: 24,
  },
  slider: {
    flex: 1,
    height: 24,
  },
});
