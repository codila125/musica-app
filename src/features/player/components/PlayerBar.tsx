import { GlassView } from 'expo-glass-effect';
import { Image } from 'expo-image';
import { SymbolView } from 'expo-symbols';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { Track } from '@/shared/types/track';

type PlayerBarProps = {
  readonly track: Track;
  readonly isPlaying: boolean;
  readonly onPressPlayPause: () => void;
};

export function PlayerBar({ track, isPlaying, onPressPlayPause }: PlayerBarProps) {
  const theme = useTheme();

  return (
    <GlassView style={styles.bar} glassEffectStyle="regular">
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
      <Pressable
        onPress={onPressPlayPause}
        hitSlop={Spacing.three}
        accessibilityRole="button"
        accessibilityLabel={isPlaying ? 'Pause' : 'Play'}>
        <SymbolView
          name={isPlaying ? 'pause.fill' : 'play.fill'}
          size={22}
          tintColor={theme.text}
        />
      </Pressable>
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
});
