import { deleteSecureValue, readSecureValue, writeSecureValue } from './secure-store';

const listeners = new Set<() => void>();
let revision = 0;

function noteChange(): void {
  revision += 1;
  for (const listener of listeners) listener();
}

/** Changes whenever a login is saved or removed, so lists of the server before are loaded anew. */
export function getConnectionRevision(): number {
  return revision;
}

export function subscribeToConnections(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export async function saveConnection<C>(key: string, connection: C): Promise<void> {
  await writeSecureValue(key, JSON.stringify(connection));
  noteChange();
}

export async function loadConnection<C>(key: string): Promise<C | null> {
  const raw = await readSecureValue(key);
  if (raw === null) {
    return null;
  }
  try {
    return JSON.parse(raw) as C;
  } catch {
    // Corrupt entry — drop it so the user can reconnect cleanly.
    await deleteSecureValue(key);
    return null;
  }
}

export async function clearConnection(key: string): Promise<void> {
  await deleteSecureValue(key);
  noteChange();
}
