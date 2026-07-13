import type { AudioAssetRecord, Track } from './library.types';

function titleFromFilename(filename: string): string {
  const lastDot = filename.lastIndexOf('.');
  return lastDot > 0 ? filename.slice(0, lastDot) : filename;
}

export function toTrack(record: AudioAssetRecord): Track {
  return {
    id: record.id,
    uri: record.uri,
    title: titleFromFilename(record.filename),
    durationMs: record.durationMs ?? 0,
  };
}

export function toTracks(records: readonly AudioAssetRecord[]): readonly Track[] {
  return records.map(toTrack);
}
