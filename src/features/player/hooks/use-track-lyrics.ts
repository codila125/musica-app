import { useEffect, useState } from 'react';

import { embeddedLyrics, fetchLyricsForTrack } from '@/lib/lyrics';
import type { Track } from '@/shared/types/track';

export type TrackLyrics =
  | { readonly status: 'idle' }
  | { readonly status: 'loading' }
  | { readonly status: 'ready'; readonly lyrics: string }
  | { readonly status: 'missing' };

type LookupResult = { readonly trackId: string; readonly lyrics: string | null };

/** Looks up the track's lyrics while they are shown, retrying misses each time they reopen. */
export function useTrackLyrics(
  track: Track,
  { isEnabled }: { readonly isEnabled: boolean },
): TrackLyrics {
  const [lookup, setLookup] = useState<LookupResult | null>(null);
  const lyrics =
    embeddedLyrics(track) ?? (lookup?.trackId === track.id ? lookup.lyrics : undefined);
  const hasLyrics = typeof lyrics === 'string';

  useEffect(() => {
    if (!isEnabled) {
      setLookup((current) => (current?.lyrics === null ? null : current));
      return;
    }
    if (hasLyrics) return;

    let isActive = true;
    const controller = new AbortController();
    void fetchLyricsForTrack(track, { signal: controller.signal }).then((result) => {
      if (isActive) setLookup({ trackId: track.id, lyrics: result });
    });
    return () => {
      isActive = false;
      controller.abort();
    };
  }, [hasLyrics, isEnabled, track]);

  if (hasLyrics) return { status: 'ready', lyrics };
  if (!isEnabled) return { status: 'idle' };
  return lyrics === null ? { status: 'missing' } : { status: 'loading' };
}
