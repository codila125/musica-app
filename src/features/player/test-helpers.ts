import type { Track } from '@/shared/types/track';

export function makeTrack(id: string, uriPrefix = 'file:///'): Track {
  return { id, uri: `${uriPrefix}${id}.mp3`, title: id, durationMs: 1000 };
}

export function makeQueue(ids: readonly string[], uriPrefix = 'file:///'): readonly Track[] {
  return ids.map((id) => makeTrack(id, uriPrefix));
}
