import { GlassView } from 'expo-glass-effect';
import { LinearGradient } from 'expo-linear-gradient';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/shared/components/ThemedText';
import { ThemedView } from '@/shared/components/ThemedView';
import { HAS_NATIVE_GLASS_EFFECT, MaxContentWidth, Spacing, TabBarHeight } from '@/shared/theme';
import { SourceDropdown } from '@/features/library/components/SourceDropdown';
import { useMusicSource } from '@/features/library/hooks/use-music-source';
import { PlayerBar } from '@/features/player/components/PlayerBar';
import { ShuffleButton } from '@/features/player/components/ShuffleButton';
import { usePlayer } from '@/features/player/hooks/use-player';
import { useTheme } from '@/shared/hooks/use-theme';
import { TrackList } from './components/TrackList';

export function HomeScreen() {
  const insets = useSafeAreaInsets();
  const theme = useTheme();
  const {
    available,
    activeSource,
    tracks,
    isLoading,
    isLoadingMore,
    hasMore,
    error,
    retry,
    loadMore,
    selectSource,
  } = useMusicSource();
  const {
    currentTrack,
    isPlaying,
    hasNext,
    hasPrevious,
    isShuffled,
    toggleTrack,
    playNext,
    playPrevious,
    toggleShuffle,
  } = usePlayer(tracks, activeSource);

  if (activeSource === null) {
    return (
      <ThemedView style={styles.centered}>
        <ThemedView type="backgroundElement" style={styles.hintBox}>
          <View style={styles.hintRow}>
            <ThemedText type="small">No music source</ThemedText>
            <ThemedView type="backgroundSelected" style={styles.hintCode}>
              <ThemedText type="small">Set one up in Settings</ThemedText>
            </ThemedView>
          </View>
        </ThemedView>
      </ThemedView>
    );
  }

  // Dropdown floats over the top; the list scrolls the full height beneath it
  // and beneath the native tab bar, so both read as translucent overlays.
  const overlayTop = insets.top + Spacing.two;
  const contentPaddingTop = overlayTop + TabBarHeight + Spacing.three;
  const contentPaddingBottom = insets.bottom + TabBarHeight + Spacing.four;

  return (
    <ThemedView style={styles.container}>
      {isLoading ? (
        <ActivityIndicator style={{ marginTop: contentPaddingTop }} />
      ) : error ? (
        <ThemedView
          style={[
            styles.errorState,
            {
              paddingTop: contentPaddingTop,
              paddingBottom: contentPaddingBottom,
            },
          ]}
        >
          <ThemedText type="small" themeColor="textSecondary">
            {error}
          </ThemedText>
          <Pressable
            accessibilityRole="button"
            onPress={retry}
            style={[styles.retryButton, { backgroundColor: theme.backgroundSelected }]}
          >
            <ThemedText type="smallBold">Try again</ThemedText>
          </Pressable>
        </ThemedView>
      ) : (
        <TrackList
          tracks={tracks}
          currentTrackId={currentTrack?.id ?? null}
          isLoadingMore={isLoadingMore}
          hasMore={hasMore}
          contentPaddingTop={contentPaddingTop}
          contentPaddingBottom={contentPaddingBottom}
          onLoadMore={loadMore}
          onTrackPress={toggleTrack}
        />
      )}

      <LinearGradient
        pointerEvents="none"
        colors={[theme.background, `${theme.background}00`]}
        style={[styles.fade, { top: 0, height: contentPaddingTop }]}
      />
      <LinearGradient
        pointerEvents="none"
        colors={[`${theme.background}00`, theme.background]}
        style={[styles.fade, { bottom: 0, height: contentPaddingBottom }]}
      />

      {currentTrack ? (
        // Native tabs have automatic insets disabled, so include both the
        // system safe area and the native tab bar before positioning the bar.
        <View style={[styles.playerOverlay, { bottom: insets.bottom + TabBarHeight }]}>
          <PlayerBar
            track={currentTrack}
            isPlaying={isPlaying}
            hasNext={hasNext}
            hasPrevious={hasPrevious}
            onPressPlayPause={() => toggleTrack(currentTrack)}
            onPressNext={playNext}
            onPressPrevious={playPrevious}
          />
        </View>
      ) : null}

      <View style={[styles.dropdownOverlay, { top: overlayTop }]} pointerEvents="box-none">
        <GlassView
          style={[
            styles.dropdownPlate,
            !HAS_NATIVE_GLASS_EFFECT && { backgroundColor: theme.backgroundElement },
          ]}
          glassEffectStyle="regular"
        >
          <SourceDropdown
            activeSource={activeSource}
            available={available}
            onSelect={selectSource}
          />
        </GlassView>

        <ShuffleButton isShuffled={isShuffled} onPress={toggleShuffle} style={styles.shuffleHost} />
      </View>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.four,
  },
  hintBox: {
    alignSelf: 'stretch',
    maxWidth: MaxContentWidth,
    padding: Spacing.four,
    borderRadius: Spacing.four,
  },
  hintRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  hintCode: {
    borderRadius: Spacing.two,
    paddingVertical: Spacing.half,
    paddingHorizontal: Spacing.two,
  },
  errorState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.three,
    paddingHorizontal: Spacing.four,
  },
  retryButton: {
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.two,
    borderRadius: Spacing.three,
  },
  fade: {
    position: 'absolute',
    left: 0,
    right: 0,
  },
  dropdownOverlay: {
    position: 'absolute',
    left: Spacing.four,
    right: Spacing.four,
    alignItems: 'center',
  },
  dropdownPlate: {
    width: '60%',
    paddingHorizontal: Spacing.three,
    borderRadius: Spacing.four,
    overflow: 'hidden',
  },
  // Pinned to the right edge so the dropdown stays centred in the overlay.
  shuffleHost: {
    position: 'absolute',
    right: 0,
    height: TabBarHeight,
  },
  playerOverlay: {
    position: 'absolute',
    left: 0,
    right: 0,
  },
});
