/** A playable audio track, resolved from any source (local or remote). */
export type Track = {
  readonly id: string;
  readonly uri: string;
  readonly title: string;
  readonly durationMs: number;
  /** Cover art URL, when the source provides one. */
  readonly artworkUrl?: string;
  /** Uppercased file format, e.g. "MP3", "FLAC", when known. */
  readonly format?: string;
};
