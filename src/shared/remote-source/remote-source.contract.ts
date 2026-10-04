import type { Track } from '@/shared/types/track';
import type { SortSelection } from '@/shared/types/track-sort';

export const TRACK_PAGE_SIZE = 50;

export type RemoteCredentials = {
  readonly serverUrl: string;
  readonly username: string;
  readonly password: string;
};

/** Every stored connection carries at least the server URL (for display). */
export type RemoteConnectionBase = { readonly serverUrl: string };

export type ConnectOutcome<C> =
  | { ok: true; connection: C; trackCount: number }
  | { ok: false; error: string };

export type ReconnectOutcome = { ok: true; trackCount: number } | { ok: false };

/** Per-service plug-in: the only code that differs between Jellyfin, Subsonic, … */
export type RemoteSourceAdapter<C extends RemoteConnectionBase> = {
  readonly name: string;
  readonly storageKey: string;
  connect(credentials: RemoteCredentials): Promise<ConnectOutcome<C>>;
  reconnect(connection: C): Promise<ReconnectOutcome>;
  /** Fetch one page of playable tracks; reject on failure, return empty at the end. */
  fetchTracks(connection: C, page: TrackPage): Promise<readonly Track[]>;
};

/** A slice of a track listing, for lazy scroll paging. */
export type TrackPage = {
  readonly signal?: AbortSignal;
  readonly offset: number;
  readonly limit: number;
  readonly query?: string;
  readonly sort?: SortSelection;
};
