import type { Track } from '@/shared/types/track';

/** How far playback moves before its position is saved again, in seconds. */
const PROGRESS_SAVE_INTERVAL_SECONDS = 10;

/** What is needed to resume after a relaunch. Holds ids only, never URIs carrying tokens. */
export type PlaybackSession = {
  readonly sourceKey: string | null;
  readonly trackId: string;
  readonly positionSeconds: number;
};

function isPlaybackSession(value: unknown): value is PlaybackSession {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Record<string, unknown>;
  return (
    (typeof record.sourceKey === 'string' || record.sourceKey === null) &&
    typeof record.trackId === 'string' &&
    typeof record.positionSeconds === 'number'
  );
}

export function parsePlaybackSession(raw: string | null): PlaybackSession | null {
  if (raw === null) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    return isPlaybackSession(parsed) ? parsed : null;
  } catch (error) {
    console.warn('Ignoring an unreadable playback session', error);
    return null;
  }
}

export function shouldSaveProgress(savedSeconds: number, currentSeconds: number): boolean {
  return Math.abs(currentSeconds - savedSeconds) >= PROGRESS_SAVE_INTERVAL_SECONDS;
}

export type SourceQueues = ReadonlyMap<string | null, { readonly tracks: readonly Track[] }>;

/** The saved track in its own source's registered queue, or null until that queue holds it. */
export function findSessionTrack(session: PlaybackSession, queues: SourceQueues): Track | null {
  const tracks = queues.get(session.sourceKey)?.tracks ?? [];
  return tracks.find((track) => track.id === session.trackId) ?? null;
}
