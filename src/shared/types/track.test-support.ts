import type { Track } from './track';

export function makeTrack(overrides: Partial<Track> = {}): Track {
  return {
    id: 'track-1',
    uri: 'file:///music/track-1.mp3',
    title: 'Track One',
    durationMs: 65_000,
    ...overrides,
  };
}
