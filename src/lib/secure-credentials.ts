import * as SecureStore from 'expo-secure-store';

export async function saveConnection<C>(key: string, connection: C): Promise<void> {
  await SecureStore.setItemAsync(key, JSON.stringify(connection));
}

export async function loadConnection<C>(key: string): Promise<C | null> {
  const raw = await SecureStore.getItemAsync(key);
  if (raw === null) {
    return null;
  }
  try {
    return JSON.parse(raw) as C;
  } catch {
    // Corrupt entry — drop it so the user can reconnect cleanly.
    await SecureStore.deleteItemAsync(key);
    return null;
  }
}

export async function clearConnection(key: string): Promise<void> {
  await SecureStore.deleteItemAsync(key);
}
