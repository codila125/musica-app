import { deleteSecureValue, readSecureValue, writeSecureValue } from './secure-store';

export async function saveConnection<C>(key: string, connection: C): Promise<void> {
  await writeSecureValue(key, JSON.stringify(connection));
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
}
