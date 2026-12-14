import type { ReactElement } from 'react';
import { StyleSheet } from 'react-native';

import type { TrackLyrics } from '@/features/player/hooks/use-track-lyrics';
import { ThemedText } from '@/shared/components/ThemedText';

function lyricsMessage(lyrics: TrackLyrics): string {
  switch (lyrics.status) {
    case 'ready':
      return lyrics.lyrics;
    case 'missing':
      return 'No lyrics found';
    case 'idle':
    case 'loading':
      return 'Loading lyrics…';
  }
}

export function LyricsText({ lyrics }: { readonly lyrics: TrackLyrics }): ReactElement {
  return (
    <ThemedText type="small" style={styles.text}>
      {lyricsMessage(lyrics)}
    </ThemedText>
  );
}

const styles = StyleSheet.create({
  text: {
    textAlign: 'center',
  },
});
