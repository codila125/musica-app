import type { Track } from '@/shared/types/track';

export type { Track };

/** Resolved fields from a media-library audio asset, SDK-free. */
export type AudioAssetRecord = {
  readonly id: string;
  readonly uri: string;
  readonly filename: string;
  /** The title and artist written in the file, when there are any. */
  readonly title?: string;
  readonly artist?: string;
  readonly durationMs: number | undefined;
};

export type MusicLibraryState =
  | { status: 'idle' }
  | { status: 'denied' }
  | { status: 'checking' }
  | { status: 'error'; message: string }
  | { status: 'ready' };

/** Where the Home screen fetches music from. */
export type MusicSource = 'local' | 'jellyfin' | 'subsonic';
