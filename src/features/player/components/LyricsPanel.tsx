import { type ReactElement, useMemo } from 'react';
import { type DimensionValue, ScrollView, StyleSheet, View } from 'react-native';

import type { TrackLyrics } from '@/features/player/hooks/use-track-lyrics';
import { parseLrc } from '@/lib/lrc';
import { getOnlineLyricsEnabled } from '@/lib/online-lyrics-preference';
import { Surface } from '@/shared/components/Surface';
import { ThemedText } from '@/shared/components/ThemedText';

import { lyricTextStyle } from './LyricLine';
import { PanelMessage } from './PanelMessage';
import type { PlayerLayout } from './player-layout';
import { SyncedLyrics } from './SyncedLyrics';

const LOADING_WIDTHS: readonly DimensionValue[] = ['78%', '62%', '86%', '54%', '72%', '80%', '46%'];
const LOADING_FADE = 0.12;

type LyricsPanelProps = {
  readonly lyrics: TrackLyrics;
  readonly look: PlayerLayout['lyrics'];
  readonly padding: number;
  /** Beside the cover on wide screens, where words are left-aligned. */
  readonly isBeside: boolean;
};

/** Follows the song when the lyrics carry timings, and shows them as plain text otherwise. */
export function LyricsPanel({ lyrics, look, padding, isBeside }: LyricsPanelProps): ReactElement {
  const text = lyrics.status === 'ready' ? lyrics.lyrics : null;
  const lines = useMemo(() => (text === null ? null : parseLrc(text)), [text]);

  if (lines !== null) return <SyncedLyrics lines={lines} look={look} padding={padding} />;
  if (text !== null) {
    return (
      <ScrollView
        testID="lyrics-scroll"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.plain, { paddingHorizontal: padding }]}
      >
        <ThemedText style={lyricTextStyle(look)}>{text}</ThemedText>
      </ScrollView>
    );
  }
  if (lyrics.status === 'missing') {
    return (
      <PanelMessage
        title="No lyrics for this song"
        message={
          getOnlineLyricsEnabled() ? 'None in your music or on lrclib.net.' : 'None in your music.'
        }
        isBeside={isBeside}
      />
    );
  }
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel="Loading lyrics"
      style={[styles.loading, { paddingHorizontal: padding }]}
    >
      {LOADING_WIDTHS.map((width, index) => (
        <Surface
          key={String(width)}
          material="raised"
          style={[styles.loadingLine, { width, opacity: 1 - index * LOADING_FADE }]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  plain: {
    paddingTop: 12,
    paddingBottom: 72,
  },
  loading: {
    paddingTop: 24,
    gap: 28,
  },
  loadingLine: {
    height: 22,
    borderRadius: 11,
  },
});
