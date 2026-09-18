import type { Track } from '@/shared/types/track';

export function makeQueue(
  ids: readonly string[],
  uriPrefix = 'file:///',
): readonly Track[] {
  return ids.map((id) => ({ id, uri: `${uriPrefix}${id}.mp3`, title: id, durationMs: 1000 }));
}
