import { type ReactElement, useMemo } from 'react';

import type { TrackLyrics } from '@/features/player/hooks/use-track-lyrics';
import { parseLrc } from '@/lib/lrc';
import { LyricsText } from './LyricsText';
import { ScrollPanel } from './ScrollPanel';
import { SyncedLyrics } from './SyncedLyrics';

/** Follows the song when the lyrics carry timings, and shows them as plain text otherwise. */
export function LyricsPanel({ lyrics }: { readonly lyrics: TrackLyrics }): ReactElement {
  const text = lyrics.status === 'ready' ? lyrics.lyrics : null;
  const lines = useMemo(() => (text === null ? null : parseLrc(text)), [text]);
  if (lines !== null) return <SyncedLyrics lines={lines} />;
  return (
    <ScrollPanel>
      <LyricsText lyrics={lyrics} />
    </ScrollPanel>
  );
}
