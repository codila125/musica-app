import { describe, expect, it } from 'bun:test';
import type { Track } from '@/shared/types/track';
import { trackStorageKey } from './track-storage-key';

function makeTrack(overrides: Partial<Track> = {}): Track {
  return {
    id: 'a-b',
    uri: 'https://one.example/music/stream',
    title: 'Song',
    durationMs: 1,
    ...overrides,
  };
}

describe('trackStorageKey', () => {
  it('distinguishes tracks whose old sanitized IDs collided', () => {
    // Given two IDs differing only in punctuation
    const first = makeTrack();
    const second = makeTrack({ id: 'a_b' });

    // When their storage keys are generated
    const key = trackStorageKey(first);

    // Then each track gets its own fixed-length filename-safe key
    expect(key).not.toBe(trackStorageKey(second));
    expect(key).toMatch(/^[a-f0-9]{64}$/);
  });

  it('distinguishes the same ID on different servers and server paths', () => {
    // Given the same song ID from distinct sources
    const first = makeTrack();
    const otherServer = makeTrack({ uri: 'https://two.example/music/stream' });
    const otherPath = makeTrack({ uri: 'https://one.example/other/stream' });

    // When the source keys are generated
    const keys = new Set([
      trackStorageKey(first),
      trackStorageKey(otherServer),
      trackStorageKey(otherPath),
    ]);

    // Then all sources remain distinct
    expect(keys.size).toBe(3);
  });

  it('reuses a key after authentication credentials rotate', () => {
    // Given two authenticated URLs for the same account and song
    const first = makeTrack({
      uri: 'https://one.example/rest/stream.view?id=a-b&u=alice&t=old&s=old',
    });
    const renewed = makeTrack({
      uri: 'https://one.example/rest/stream.view?id=a-b&u=alice&t=new&s=new',
    });

    // When credentials change
    const key = trackStorageKey(renewed);

    // Then existing downloaded audio remains addressable
    expect(key).toBe(trackStorageKey(first));
  });
});
