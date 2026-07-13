import * as SecureStore from 'expo-secure-store';

import type { MusicSource } from './library.types';
import { isMusicSource } from './source.service';

const ACTIVE_SOURCE_KEY = 'library.activeSource';

export async function saveActiveSource(source: MusicSource): Promise<void> {
  await SecureStore.setItemAsync(ACTIVE_SOURCE_KEY, source);
}

export async function loadActiveSource(): Promise<MusicSource | null> {
  const raw = await SecureStore.getItemAsync(ACTIVE_SOURCE_KEY);
  return isMusicSource(raw) ? raw : null;
}
