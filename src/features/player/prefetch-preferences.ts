import * as SecureStore from 'expo-secure-store';

const STORAGE_KEY = 'player.prefetch-enabled';
const listeners = new Set<() => void>();
let isEnabled = true;
let revision = 0;

function publish(value: boolean): void {
  isEnabled = value;
  for (const listener of listeners) listener();
}

export function getPrefetchEnabled(): boolean {
  return isEnabled;
}

export function subscribeToPrefetchPreference(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export async function loadPrefetchEnabled(): Promise<void> {
  const currentRevision = revision;
  const saved = await SecureStore.getItemAsync(STORAGE_KEY);
  if (revision === currentRevision) publish(saved !== 'false');
}

export async function savePrefetchEnabled(value: boolean): Promise<void> {
  await SecureStore.setItemAsync(STORAGE_KEY, String(value));
  revision += 1;
  publish(value);
}
