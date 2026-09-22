import { GlassView } from 'expo-glass-effect';
import { SymbolView } from 'expo-symbols';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/shared/components/ThemedText';
import { TrackArtwork } from '@/shared/components/TrackArtwork';
import { useTheme } from '@/shared/hooks/use-theme';
import { HAS_NATIVE_GLASS_EFFECT, Spacing } from '@/shared/theme';
import type { Track } from '@/shared/types/track';
import { formatDuration } from '@/shared/utils/format-duration';
import { fetchLyrics } from '@/lib/lyrics';

import { DownloadButton } from '@/features/offline/components/DownloadButton';
import type { TrackDownloadAction } from '@/features/offline/offline.types';
import { LyricsPanel } from './LyricsPanel';
import { PlayerProgress } from './PlayerProgress';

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
  readonly downloadAction?: TrackDownloadAction;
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
  downloadAction,
}: PlayerBarProps) {
  const theme = useTheme();
  const [pendingSeek, setPendingSeek] = useState<number | null>(null);
  const [isLyricsExpanded, setIsLyricsExpanded] = useState(false);
  const [lyrics, setLyrics] = useState<string | null | undefined>(track.lyrics);
  const [isLoadingLyrics, setIsLoadingLyrics] = useState(false);
  const pendingSeekRef = useRef<number | null>(null);
  const trackIdRef = useRef(track.id);

  useEffect(() => {
    if (trackIdRef.current === track.id) return;
    trackIdRef.current = track.id;
    pendingSeekRef.current = null;
    setPendingSeek(null);
    setIsLyricsExpanded(false);
    setLyrics(track.lyrics);
    setIsLoadingLyrics(false);
  }, [track.id, track.lyrics]);

  useEffect(() => {
    if (!isLyricsExpanded || lyrics !== undefined || !track.lyricsUri) return;

    let isActive = true;
    setIsLoadingLyrics(true);
    void fetchLyrics(track.lyricsUri).then((loadedLyrics) => {
      if (!isActive) return;
      setLyrics(loadedLyrics);
      setIsLoadingLyrics(false);
    });

    return () => {
      isActive = false;
    };
  }, [isLyricsExpanded, lyrics, track.lyricsUri]);

  function handleProgressChange(seconds: number): void {
    pendingSeekRef.current = seconds;
    setPendingSeek(seconds);
  }

  function handleProgressChangeFinished(): void {
    const seconds = pendingSeekRef.current;
    pendingSeekRef.current = null;
    setPendingSeek(null);
    if (seconds !== null) onSeek(seconds);
  }

  const displayedCurrentTime = pendingSeek ?? currentTime;

  return (
    <GlassView
      style={[styles.bar, !HAS_NATIVE_GLASS_EFFECT && { backgroundColor: theme.backgroundElement }]}
      glassEffectStyle="regular"
    >
      <Pressable
        testID="lyrics-toggle"
        onPress={() => setIsLyricsExpanded((expanded) => !expanded)}
        hitSlop={Spacing.two}
        accessibilityRole="button"
        accessibilityLabel={isLyricsExpanded ? 'Hide lyrics' : 'Show lyrics'}
        style={styles.lyricsToggle}
      >
        <SymbolView
          name={{
            ios: isLyricsExpanded ? 'chevron.down' : 'chevron.up',
            android: isLyricsExpanded ? 'expand_more' : 'expand_less',
            web: isLyricsExpanded ? 'expand_more' : 'expand_less',
          }}
          size={18}
          style={styles.lyricsArrow}
          tintColor={theme.text}
        />
      </Pressable>
      {isLyricsExpanded ? <LyricsPanel lyrics={lyrics} isLoading={isLoadingLyrics} /> : null}
      <View style={styles.content}>
        <TrackArtwork track={track} />
        <View style={styles.title}>
          <ThemedText type="smallBold" numberOfLines={1}>
            {track.title}
          </ThemedText>
          {track.artist ? (
            <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
              {track.artist}
            </ThemedText>
          ) : null}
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
          {formatDuration(displayedCurrentTime * 1000)}
        </ThemedText>
        <PlayerProgress
          value={currentTime}
          maximumValue={Math.max(duration, 1)}
          disabled={duration <= 0}
          minimumTrackTintColor={theme.text}
          maximumTrackTintColor={theme.textSecondary}
          thumbTintColor={theme.text}
          onValueChange={handleProgressChange}
          onValueChangeFinished={handleProgressChangeFinished}
          style={styles.slider}
        />
        <ThemedText type="small" themeColor="textSecondary">
          {formatDuration(duration * 1000)}
        </ThemedText>
        {downloadAction ? (
          <View testID="download-control" style={styles.downloadControl}>
            <DownloadButton {...downloadAction} />
          </View>
        ) : null}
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
  lyricsToggle: {
    alignSelf: 'center',
    paddingHorizontal: Spacing.one,
    paddingVertical: 0,
  },
  lyricsArrow: {
    transform: [{ scaleX: 2.5 }],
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
  downloadControl: {
    marginLeft: Spacing.two,
  },
});
