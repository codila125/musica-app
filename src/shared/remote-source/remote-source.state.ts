export type RemoteSourceState =
  | { status: 'disconnected' }
  | { status: 'checking' }
  | { status: 'connected'; serverUrl: string; trackCount: number };

export type ConnectResult = { ok: true } | { ok: false; error: string };
