/** A playable audio track, resolved from any source (local or remote). */
export type Track = {
  readonly id: string;
  readonly uri: string;
  readonly title: string;
  /** Artist name, when the source provides one. */
  readonly artist?: string;
  readonly durationMs: number;
  /** Cover art URL, when the source provides one. */
  readonly artworkUrl?: string;
  /** Plain-text lyrics, when the source provides them. */
  readonly lyrics?: string;
  /** Authenticated lyrics endpoint, when the source supports on-demand lyrics. */
  readonly lyricsUri?: string;
  /** Uppercased file format, e.g. "MP3", "FLAC", when known. */
  readonly format?: string;
  /** Unix timestamp for when this track was saved for offline playback. */
  readonly downloadedAt?: number;
  /** Loudness normalization gain in decibels, when the source has analysed the track. */
  readonly gainDb?: number;
  /** Server playlist occurrence id, distinct from the library track id. */
  readonly playlistEntryId?: string;
};
