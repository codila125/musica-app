import { useEffect, useRef } from 'react';
import { EMPTY_LISTEN, recordListen } from '@/features/play-reporting/listen-tracker';
import type { Track } from '@/shared/types/track';

export type PlayReportingOptions = {
  readonly currentTrack: Track | null;
  /** Seconds. */
  readonly currentTime: number;
  /** Seconds. */
  readonly duration: number;
  readonly reportPlay: (track: Track, playedAtMs: number) => Promise<void>;
};

/** Reports each track to its server once enough of it has really been heard. */
export function usePlayReporting({
  currentTrack,
  currentTime,
  duration,
  reportPlay,
}: PlayReportingOptions): void {
  const listenRef = useRef(EMPTY_LISTEN);

  useEffect(() => {
    if (currentTrack === null) return;

    const update = recordListen(listenRef.current, {
      trackId: currentTrack.id,
      positionSeconds: currentTime,
      durationSeconds: duration,
    });
    listenRef.current = update.progress;
    if (!update.isNewlyCounted) return;

    void reportPlay(currentTrack, Date.now()).catch((error: unknown) => {
      console.warn('Failed to report a play', error);
    });
  }, [currentTime, currentTrack, duration, reportPlay]);
}
