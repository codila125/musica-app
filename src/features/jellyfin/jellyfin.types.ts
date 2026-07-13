export type JellyfinConnection = {
  readonly serverUrl: string;
  readonly userId: string;
  readonly token: string;
  readonly deviceId: string;
};

export type JellyfinCredentials = {
  readonly serverUrl: string;
  readonly username: string;
  readonly password: string;
};

export type JellyfinState =
  | { status: 'disconnected' }
  | { status: 'checking' }
  | { status: 'connected'; serverUrl: string; trackCount: number };

/** Result of a parse step: either a value or a typed failure message. */
export type ParseResult<T> = { ok: true; value: T } | { ok: false; error: string };
