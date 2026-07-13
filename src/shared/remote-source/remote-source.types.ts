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

export type ReconnectOutcome =
  | { ok: true; trackCount: number }
  | { ok: false };

/** Per-service plug-in: the only code that differs between Jellyfin, Subsonic, … */
export type RemoteSourceAdapter<C extends RemoteConnectionBase> = {
  readonly name: string;
  readonly storageKey: string;
  connect(credentials: RemoteCredentials): Promise<ConnectOutcome<C>>;
  reconnect(connection: C): Promise<ReconnectOutcome>;
};

export type RemoteSourceState =
  | { status: 'disconnected' }
  | { status: 'checking' }
  | { status: 'connected'; serverUrl: string; trackCount: number };

export type ConnectResult = { ok: true } | { ok: false; error: string };

/** Result of a parse step: either a value or a typed failure message. */
export type ParseResult<T> = { ok: true; value: T } | { ok: false; error: string };
