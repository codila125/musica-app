import { GlassView } from 'expo-glass-effect';
import { SymbolView } from 'expo-symbols';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { DownloadButton } from '@/features/offline/components/DownloadButton';
import type { TrackDownloadAction } from '@/features/offline/offline.types';
import { fetchLyricsForTrack } from '@/lib/lyrics';
import { ThemedText } from '@/shared/components/ThemedText';
import { TrackArtwork } from '@/shared/components/TrackArtwork';
import { useTheme } from '@/shared/hooks/use-theme';
import { ControlButtonSize, HAS_NATIVE_GLASS_EFFECT, Spacing } from '@/shared/theme';
import type { Track } from '@/shared/types/track';
import { formatDuration } from '@/shared/utils/format-duration';
import type { PlaybackMode } from '../player.service';
import { LyricsPanel } from './LyricsPanel';
import { PlayerProgress } from './PlayerProgress';
import { ShuffleButton } from './ShuffleButton';
import { SHUFFLE_BUTTON_SIZE } from './shuffle-button.types';
import { UpNextPanel } from './UpNextPanel';

export type PlayerBarProps = {
  readonly track: Track;
  readonly isPlaying: boolean;
  readonly currentTime: number;
  readonly duration: number;
  readonly hasNext: boolean;
  readonly hasPrevious: boolean;
  readonly isLiked?: boolean;
  readonly playbackMode?: PlaybackMode;
  readonly onSeek: (seconds: number) => void;
  readonly onPressPlayPause: () => void;
  readonly onPressNext: () => void;
  readonly onPressPrevious: () => void;
  readonly onPressLike?: () => void;
  readonly onPressPlaybackMode?: () => void;
  readonly queueTracks?: readonly Track[];
  readonly onSelectQueueTrack?: (track: Track) => void;
  readonly onRemoveQueueTrack?: (track: Track) => void;
  readonly onReorderQueueTrack?: (track: Track, targetIndex: number) => void;
  readonly downloadAction?: TrackDownloadAction;
};

export function PlayerBar({
  track,
  isPlaying,
  currentTime,
  duration,
  hasNext,
  hasPrevious,
  isLiked,
  playbackMode,
  onSeek,
  onPressPlayPause,
  onPressNext,
  onPressPrevious,
  onPressLike,
  onPressPlaybackMode,
  queueTracks,
  onSelectQueueTrack,
  onRemoveQueueTrack,
  onReorderQueueTrack,
  downloadAction,
}: PlayerBarProps) {
  const theme = useTheme();
  const [pendingSeek, setPendingSeek] = useState<number | null>(null);
  const [expandedPanel, setExpandedPanel] = useState<'lyrics' | 'queue' | null>(null);
  const [isQueueDragging, setIsQueueDragging] = useState(false);
  const [queueDragPositionY, setQueueDragPositionY] = useState<number | null>(null);
  const [queueAutoScrollOffset, setQueueAutoScrollOffset] = useState(0);
  const [lyrics, setLyrics] = useState<string | null | undefined>(track.lyrics);
  const [isLoadingLyrics, setIsLoadingLyrics] = useState(false);
  const pendingSeekRef = useRef<number | null>(null);
  const trackIdRef = useRef(track.id);
  const isLyricsExpanded = expandedPanel === 'lyrics';
  const isPanelExpanded = expandedPanel !== null;

  useEffect(() => {
    if (trackIdRef.current === track.id) return;
    trackIdRef.current = track.id;
    pendingSeekRef.current = null;
    setPendingSeek(null);
    setExpandedPanel(null);
    setIsQueueDragging(false);
    setQueueDragPositionY(null);
    setQueueAutoScrollOffset(0);
    setLyrics(track.lyrics);
    setIsLoadingLyrics(false);
  }, [track.id, track.lyrics]);

  useEffect(() => {
    if (expandedPanel !== 'lyrics' || lyrics !== undefined) return;

    let isActive = true;
    setIsLoadingLyrics(true);
    void fetchLyricsForTrack(track).then((loadedLyrics) => {
      if (!isActive) return;
      setLyrics(loadedLyrics);
      setIsLoadingLyrics(false);
    });

    return () => {
      isActive = false;
    };
  }, [expandedPanel, lyrics, track]);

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

  const handleQueueDragStateChange = useCallback((isDragging: boolean): void => {
    setIsQueueDragging(isDragging);
    if (!isDragging) {
      setQueueDragPositionY(null);
      setQueueAutoScrollOffset(0);
    }
  }, []);

  const handleQueueDragPositionChange = useCallback((pageY: number | null): void => {
    setQueueDragPositionY(pageY);
    if (pageY === null) setQueueAutoScrollOffset(0);
  }, []);

  const handleQueueAutoScroll = useCallback((offsetDelta: number): void => {
    setQueueAutoScrollOffset((offset) => offset + offsetDelta);
  }, []);
  const handleSelectQueueTrack = useCallback(
    (selectedTrack: Track): void => {
      onSelectQueueTrack?.(selectedTrack);
      setExpandedPanel(null);
    },
    [onSelectQueueTrack],
  );

  const displayedCurrentTime = pendingSeek ?? currentTime;
  const upcomingTracks = useMemo(() => {
    const currentTrackIndex = queueTracks?.findIndex((queuedTrack) => queuedTrack.id === track.id);
    return !queueTracks || currentTrackIndex === undefined || currentTrackIndex === -1
      ? []
      : queueTracks.slice(currentTrackIndex + 1);
  }, [queueTracks, track.id]);
  const expandedContent =
    expandedPanel === 'lyrics' ? (
      <LyricsPanel lyrics={lyrics} isLoading={isLoadingLyrics} />
    ) : expandedPanel === 'queue' && queueTracks && onSelectQueueTrack ? (
      <UpNextPanel
        currentTrack={track}
        upcomingTracks={upcomingTracks}
        onRemoveTrack={onRemoveQueueTrack}
        onReorderTrack={onReorderQueueTrack}
        onDragStateChange={handleQueueDragStateChange}
        onDragPositionChange={handleQueueDragPositionChange}
        onAutoScroll={handleQueueAutoScroll}
        dragPositionY={queueDragPositionY}
        scrollEnabled={!isQueueDragging}
        autoScrollOffset={queueAutoScrollOffset}
        onSelectTrack={handleSelectQueueTrack}
      />
    ) : null;

  return (
    <GlassView
      testID="player-bar"
      style={[styles.bar, !HAS_NATIVE_GLASS_EFFECT && { backgroundColor: theme.backgroundElement }]}
      glassEffectStyle="regular"
    >
      <View testID="player-top-controls" style={styles.topControls}>
        {isLiked !== undefined && onPressLike ? (
          <Pressable
            testID="like-button"
            onPress={onPressLike}
            hitSlop={Spacing.two}
            accessibilityRole="button"
            accessibilityLabel={isLiked ? 'Unlike track' : 'Like track'}
            accessibilityState={{ checked: isLiked }}
            style={styles.topControlAction}
          >
            <SymbolView
              testID="like-icon"
              name={{
                ios: isLiked ? 'heart.fill' : 'heart',
                android: isLiked ? 'favorite' : 'favorite_border',
                web: isLiked ? 'favorite' : 'favorite_border',
              }}
              size={SHUFFLE_BUTTON_SIZE}
              style={styles.likeIcon}
              tintColor={isLiked ? '#FF3B30' : theme.textSecondary}
            />
          </Pressable>
        ) : (
          <View style={styles.topControlSpacer} />
        )}
        <Pressable
          testID="lyrics-toggle"
          onPress={() => setExpandedPanel((panel) => (panel === null ? 'lyrics' : null))}
          hitSlop={Spacing.two}
          accessibilityRole="button"
          accessibilityLabel={
            isLyricsExpanded
              ? 'Hide lyrics'
              : expandedPanel === 'queue'
                ? 'Collapse player panel'
                : 'Show lyrics'
          }
          style={styles.lyricsToggle}
        >
          <SymbolView
            name={{
              ios: isPanelExpanded ? 'chevron.down' : 'chevron.up',
              android: isPanelExpanded ? 'expand_more' : 'expand_less',
              web: isPanelExpanded ? 'expand_more' : 'expand_less',
            }}
            size={18}
            style={styles.lyricsArrow}
            tintColor={theme.text}
          />
        </Pressable>
        {playbackMode !== undefined && onPressPlaybackMode ? (
          <ShuffleButton playbackMode={playbackMode} onPress={onPressPlaybackMode} />
        ) : (
          <View style={styles.topControlSpacer} />
        )}
      </View>
      {expandedContent}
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
      <View
        testID="playback-progress-row"
        accessible
        accessibilityLabel="Playback progress"
        style={styles.progress}
      >
        {queueTracks && onSelectQueueTrack ? (
          <View testID="queue-control" style={styles.queueControl}>
            <Pressable
              testID="up-next-toggle"
              onPress={() => setExpandedPanel((panel) => (panel === 'queue' ? null : 'queue'))}
              hitSlop={Spacing.two}
              accessibilityRole="button"
              accessibilityLabel={expandedPanel === 'queue' ? 'Hide Up Next' : 'Open Up Next'}
              style={styles.queueButton}
            >
              <SymbolView
                name={{ ios: 'list.bullet', android: 'queue_music', web: 'queue_music' }}
                size={28}
                tintColor={theme.text}
              />
            </Pressable>
          </View>
        ) : null}
        <ThemedText testID="playback-start-time" type="small" themeColor="textSecondary">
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
  bar: {
    gap: Spacing.one,
    paddingBottom: (ControlButtonSize - SHUFFLE_BUTTON_SIZE) / 2,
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
    width: ControlButtonSize,
    height: ControlButtonSize,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topControls: {
    height: ControlButtonSize,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  topControlSpacer: {
    width: SHUFFLE_BUTTON_SIZE,
    height: ControlButtonSize,
  },
  topControlAction: {
    width: SHUFFLE_BUTTON_SIZE,
    height: SHUFFLE_BUTTON_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  likeIcon: {
    width: SHUFFLE_BUTTON_SIZE,
    height: SHUFFLE_BUTTON_SIZE,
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
    marginTop: Spacing.three,
    minHeight: 24,
  },
  slider: {
    flex: 1,
    height: 24,
  },
  queueControl: {
    marginRight: Spacing.two,
  },
  queueButton: {
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  downloadControl: {
    marginLeft: Spacing.two,
  },
});
