import type { AudioAssetRecord, Track } from './library.types';

function titleFromFilename(filename: string): string {
  const lastDot = filename.lastIndexOf('.');
  return lastDot > 0 ? filename.slice(0, lastDot) : filename;
}

function formatFromFilename(filename: string): string | undefined {
  const lastDot = filename.lastIndexOf('.');
  return lastDot > 0 ? filename.slice(lastDot + 1).toUpperCase() : undefined;
}

export function toTrack(record: AudioAssetRecord): Track {
  const format = formatFromFilename(record.filename);
  return {
    id: record.id,
    uri: record.uri,
    title: record.title ?? titleFromFilename(record.filename),
    ...(record.artist ? { artist: record.artist } : {}),
    durationMs: record.durationMs ?? 0,
    ...(format ? { format } : {}),
  };
}

export function toTracks(records: readonly AudioAssetRecord[]): readonly Track[] {
  return records.map(toTrack);
}
