import { useEffect, useRef, useState } from 'react';
import {
  findSessionTrack,
  type PlaybackSession,
  type SourceQueues,
  shouldSaveProgress,
} from '@/features/player/playback-session.service';
import { loadPlaybackSession, savePlaybackSession } from '@/features/player/playback-session.store';
import type { Track } from '@/shared/types/track';

export type PlaybackSessionOptions = {
  readonly currentTrack: Track | null;
  readonly currentSourceKey: string | null;
  /** Seconds. */
  readonly currentTime: number;
  readonly isPlaying: boolean;
  readonly queues: SourceQueues;
  /** Makes `track` current, paused at `positionSeconds`. */
  readonly restoreTrack: (track: Track, sourceKey: string | null, positionSeconds: number) => void;
};

type PendingRestore =
  | { readonly status: 'loading' }
  | { readonly status: 'waiting'; readonly session: PlaybackSession }
  | { readonly status: 'settled' };

function persist(session: PlaybackSession): void {
  void savePlaybackSession(session).catch((error: unknown) => {
    console.warn('Failed to save the playback session', error);
  });
}

/** Saves what is playing, and on launch resumes it once its source queue is registered. */
export function usePlaybackSession({
  currentTrack,
  currentSourceKey,
  currentTime,
  isPlaying,
  queues,
  restoreTrack,
}: PlaybackSessionOptions): void {
  const [pending, setPending] = useState<PendingRestore>({ status: 'loading' });
  const savedRef = useRef<PlaybackSession | null>(null);
  const wasPlayingRef = useRef(isPlaying);

  useEffect(() => {
    void loadPlaybackSession()
      .then((session) =>
        setPending(session ? { status: 'waiting', session } : { status: 'settled' }),
      )
      .catch((error: unknown) => {
        console.warn('Failed to load the playback session', error);
        setPending({ status: 'settled' });
      });
  }, []);

  useEffect(() => {
    if (pending.status !== 'waiting') return;
    if (currentTrack !== null) {
      setPending({ status: 'settled' });
      return;
    }
    const { session } = pending;
    const track = findSessionTrack(session, queues);
    if (track === null) return;
    savedRef.current = session;
    setPending({ status: 'settled' });
    restoreTrack(track, session.sourceKey, session.positionSeconds);
  }, [currentTrack, pending, queues, restoreTrack]);

  useEffect(() => {
    const wasPlaying = wasPlayingRef.current;
    wasPlayingRef.current = isPlaying;
    if (currentTrack === null) return;

    const saved = savedRef.current;
    // The status still reports the previous track's time for a moment, so a new track starts at 0.
    const isNewTrack = saved?.trackId !== currentTrack.id || saved.sourceKey !== currentSourceKey;
    const positionSeconds = isNewTrack ? 0 : currentTime;
    const isProgressDue = isPlaying && shouldSaveProgress(saved?.positionSeconds ?? 0, currentTime);
    const hasPaused = wasPlaying && !isPlaying;
    if (!isNewTrack && !isProgressDue && !hasPaused) return;

    const session = { sourceKey: currentSourceKey, trackId: currentTrack.id, positionSeconds };
    savedRef.current = session;
    persist(session);
  }, [currentSourceKey, currentTime, currentTrack, isPlaying]);
}
