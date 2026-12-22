import { readSecureValue, writeSecureValue } from '@/lib/secure-store';

import type { MusicSource } from './library.types';
import { isMusicSource } from './source.service';

const ACTIVE_SOURCE_KEY = 'library.activeSource';

export async function saveActiveSource(source: MusicSource): Promise<void> {
  await writeSecureValue(ACTIVE_SOURCE_KEY, source);
}

export async function loadActiveSource(): Promise<MusicSource | null> {
  const raw = await readSecureValue(ACTIVE_SOURCE_KEY);
  return isMusicSource(raw) ? raw : null;
}
