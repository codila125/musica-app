import { GlassView } from 'expo-glass-effect';
import { Image } from 'expo-image';
import { SymbolView } from 'expo-symbols';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { Track } from '@/shared/types/track';

type PlayerBarProps = {
  readonly track: Track;
  readonly isPlaying: boolean;
  readonly hasNext: boolean;
  readonly hasPrevious: boolean;
  readonly onPressPlayPause: () => void;
  readonly onPressNext: () => void;
  readonly onPressPrevious: () => void;
};

export function PlayerBar({
  track,
  isPlaying,
  hasNext,
  hasPrevious,
  onPressPlayPause,
  onPressNext,
  onPressPrevious,
}: PlayerBarProps) {
  const theme = useTheme();

  return (
    <GlassView
      style={[styles.bar, Platform.OS === 'android' && { backgroundColor: theme.backgroundElement }]}
      glassEffectStyle="regular"
    >
      <Image
        source={track.artworkUrl ? { uri: track.artworkUrl } : undefined}
        style={styles.cover}
        contentFit="cover"
        transition={150}
      />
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
    </GlassView>
  );
}

const styles = StyleSheet.create({
  // Mirrors the track row exactly: same cover size, gap and vertical padding,
  // so the bar reads as one more row sitting on the tab bar.
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.three,
    borderRadius: Spacing.four,
    overflow: 'hidden',
  },
  cover: {
    width: 44,
    height: 44,
    borderRadius: Spacing.two,
    backgroundColor: '#80808033',
  },
  title: {
    flex: 1,
  },
  controls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
});
