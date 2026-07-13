export type Track = {
  readonly id: string;
  readonly uri: string;
  readonly title: string;
  readonly durationMs: number;
};

/** Resolved fields from a media-library audio asset, SDK-free. */
export type AudioAssetRecord = {
  readonly id: string;
  readonly uri: string;
  readonly filename: string;
  readonly durationMs: number | undefined;
};

export type MusicLibraryState =
  | { status: 'idle' }
  | { status: 'denied' }
  | { status: 'scanning' }
  | { status: 'ready'; tracks: readonly Track[] };

/** Where the Home screen fetches music from. */
export type MusicSource = 'local' | 'jellyfin' | 'subsonic';

export type SourceTracksState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'unsupported' }
  | { status: 'ready'; tracks: readonly Track[] };
