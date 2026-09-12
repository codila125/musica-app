import { GlassView } from 'expo-glass-effect';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { HintRow } from '@/components/hint-row';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, Spacing, TabBarHeight } from '@/constants/theme';
import { SourceDropdown } from '@/features/library/components/SourceDropdown';
import { useMusicSource } from '@/features/library/hooks/use-music-source';
import { PlayerBar } from '@/features/player/components/PlayerBar';
import { ShuffleButton } from '@/features/player/components/ShuffleButton';
import { usePlayer } from '@/features/player/hooks/use-player';
import { useTheme } from '@/hooks/use-theme';
import type { Track } from '@/shared/types/track';

function formatDuration(durationMs: number): string {
  const totalSeconds = Math.round(durationMs / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

function TrackRow({
  track,
  isCurrent,
  onPress,
}: {
  readonly track: Track;
  readonly isCurrent: boolean;
  readonly onPress: () => void;
}) {
  return (
    <Pressable style={[styles.row, isCurrent && styles.rowCurrent]} onPress={onPress}>
      <Image
        source={track.artworkUrl ? { uri: track.artworkUrl } : undefined}
        style={styles.cover}
        contentFit="cover"
        transition={150}
      />
      <ThemedText type="smallBold" numberOfLines={1} style={styles.rowTitle}>
        {track.title}
      </ThemedText>
      {track.format ? (
        <ThemedText type="small" themeColor="textSecondary">
          {track.format}
        </ThemedText>
      ) : null}
      <ThemedText type="small" themeColor="textSecondary">
        {formatDuration(track.durationMs)}
      </ThemedText>
    </Pressable>
  );
}

function Separator() {
  return <View style={styles.separator} />;
}

export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const theme = useTheme();
  const {
    available,
    activeSource,
    tracks,
    isLoading,
    isLoadingMore,
    hasMore,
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
  } = usePlayer(tracks);

  if (activeSource === null) {
    return (
      <ThemedView style={styles.centered}>
        <ThemedView type="backgroundElement" style={styles.hintBox}>
          <HintRow
            title="No music source"
            hint={<ThemedText type="small">Set one up in Settings</ThemedText>}
          />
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
      ) : (
        <FlatList
          style={styles.list}
          contentContainerStyle={{
            paddingTop: contentPaddingTop,
            paddingBottom: contentPaddingBottom,
            paddingHorizontal: Spacing.three,
          }}
          data={tracks}
          keyExtractor={(track) => track.id}
          renderItem={({ item }) => (
            <TrackRow
              track={item}
              isCurrent={item.id === currentTrack?.id}
              onPress={() => toggleTrack(item)}
            />
          )}
          ItemSeparatorComponent={Separator}
          onEndReached={hasMore ? loadMore : undefined}
          onEndReachedThreshold={0.5}
          ListEmptyComponent={<ThemedText type="small">No tracks found</ThemedText>}
          ListFooterComponent={isLoadingMore ? <ActivityIndicator style={styles.footer} /> : null}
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
        // Native tab bar: `insets.bottom` already covers its height, so the
        // bar sits flush on top of it without adding TabBarHeight again.
        <View style={[styles.playerOverlay, { bottom: insets.bottom }]}>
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
        <GlassView style={styles.dropdownPlate} glassEffectStyle="regular">
          <SourceDropdown
            activeSource={activeSource}
            available={available}
            onSelect={selectSource}
          />
        </GlassView>

        <ShuffleButton
          isShuffled={isShuffled}
          onPress={toggleShuffle}
          style={styles.shuffleHost}
        />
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
  list: {
    flex: 1,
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
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.three,
    paddingVertical: Spacing.three,
  },
  cover: {
    width: 44,
    height: 44,
    borderRadius: Spacing.two,
    backgroundColor: '#80808033',
  },
  rowCurrent: {
    opacity: 0.6,
  },
  rowTitle: {
    flex: 1,
  },
  playerOverlay: {
    position: 'absolute',
    left: 0,
    right: 0,
  },
  separator: {
    height: StyleSheet.hairlineWidth,
    opacity: 0.2,
    backgroundColor: '#808080',
  },
  footer: {
    paddingVertical: Spacing.three,
  },
});
