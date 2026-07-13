import * as SecureStore from 'expo-secure-store';

import type { JellyfinConnection } from '@/features/jellyfin/jellyfin.types';

const KEY = 'jellyfin.connection';

export async function saveConnection(connection: JellyfinConnection): Promise<void> {
  await SecureStore.setItemAsync(KEY, JSON.stringify(connection));
}

export async function loadConnection(): Promise<JellyfinConnection | null> {
  const raw = await SecureStore.getItemAsync(KEY);
  if (raw === null) {
    return null;
  }
  try {
    return JSON.parse(raw) as JellyfinConnection;
  } catch {
    // Corrupt entry — drop it so the user can reconnect cleanly.
    await SecureStore.deleteItemAsync(KEY);
    return null;
  }
}

export async function clearConnection(): Promise<void> {
  await SecureStore.deleteItemAsync(KEY);
}
