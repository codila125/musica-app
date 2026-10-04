import { type ReactElement, useEffect, useRef, useState } from 'react';
import { StyleSheet } from 'react-native';
import { ThemedText } from '@/shared/components/ThemedText';
import { useTheme } from '@/shared/hooks/use-theme';
import { formatDuration } from '@/shared/utils/format-duration';
import { usePlayerProgress } from '../hooks/use-player';
import { PlayerProgress } from './PlayerProgress';

type PlaybackProgressProps = {
  readonly currentTime: number;
  readonly duration: number;
  readonly trackId: string;
  readonly onSeek: (seconds: number) => void;
};

export function PlaybackProgress({
  currentTime,
  duration,
  trackId,
  onSeek,
}: PlaybackProgressProps): ReactElement {
  const theme = useTheme();
  const [pendingSeek, setPendingSeek] = useState<number | null>(null);
  const pendingSeekRef = useRef<number | null>(null);
  const previousTrackIdRef = useRef(trackId);
  useEffect(() => {
    if (previousTrackIdRef.current === trackId) return;
    previousTrackIdRef.current = trackId;
    pendingSeekRef.current = null;
    setPendingSeek(null);
  }, [trackId]);
  return (
    <>
      <ThemedText testID="playback-start-time" type="small" themeColor="textSecondary">
        {formatDuration((pendingSeek ?? currentTime) * 1000)}
      </ThemedText>
      <PlayerProgress
        value={pendingSeek ?? currentTime}
        maximumValue={Math.max(duration, 1)}
        disabled={duration <= 0}
        minimumTrackTintColor={theme.text}
        maximumTrackTintColor={theme.textSecondary}
        thumbTintColor={theme.text}
        onValueChange={(seconds) => {
          pendingSeekRef.current = seconds;
          setPendingSeek(seconds);
        }}
        onValueChangeFinished={() => {
          const seconds = pendingSeekRef.current;
          pendingSeekRef.current = null;
          setPendingSeek(null);
          if (seconds !== null) onSeek(seconds);
        }}
        style={styles.slider}
      />
      <ThemedText type="small" themeColor="textSecondary">
        {formatDuration(duration * 1000)}
      </ThemedText>
    </>
  );
}

export function ConnectedPlaybackProgress({
  trackId,
  onSeek,
}: Omit<PlaybackProgressProps, 'currentTime' | 'duration'>): ReactElement {
  const progress = usePlayerProgress();
  return <PlaybackProgress {...progress} trackId={trackId} onSeek={onSeek} />;
}

const styles = StyleSheet.create({ slider: { flex: 1, height: 24 } });
