import { afterEach, beforeEach, describe, expect, it, spyOn } from 'bun:test';
import { mockSecureStore } from '@/lib/secure-store.test-support';
import { notifySourceAvailabilityChanged } from '@/shared/source-availability-events';
import type { Track } from '@/shared/types/track';

await mockSecureStore();
const SecureStore = await import('expo-secure-store');
const { fetchLyricsForTrack } = await import('./lyrics');
const { saveOnlineLyricsEnabled } = await import('./online-lyrics-preference');

const TRACK: Track = {
  id: 'track-1',
  uri: 'https://example.com/track.mp3',
  lyricsUri: 'https://example.com/lyrics',
  title: 'Track One',
  durationMs: 181_000,
};
const originalFetch = globalThis.fetch;
let requestedHosts: string[] = [];

beforeEach(() => {
  notifySourceAvailabilityChanged();
  requestedHosts = [];
  globalThis.fetch = Object.assign(
    async (input: RequestInfo | URL) => {
      requestedHosts.push(new URL(String(input)).host);
      return new Response('', { status: 404 });
    },
    { preconnect: originalFetch.preconnect },
  );
});

afterEach(async () => {
  globalThis.fetch = originalFetch;
  await saveOnlineLyricsEnabled(true);
});

describe('online lyrics preference', () => {
  it('looks lyrics up online by default', async () => {
    // Given no saved choice

    // When the server has no lyrics
    await fetchLyricsForTrack(TRACK);

    // Then LRCLIB is asked after the server
    expect(requestedHosts).toEqual(['example.com', 'lrclib.net']);
  });

  it('asks only the server when online lyrics are off', async () => {
    // Given a listener who turned online lyrics off
    await saveOnlineLyricsEnabled(false);

    // When the server has no lyrics
    const lyrics = await fetchLyricsForTrack(TRACK);

    // Then nothing is sent to LRCLIB
    expect(lyrics).toBeNull();
    expect(requestedHosts).toEqual(['example.com']);
  });

  it('respects a choice saved in an earlier session', async () => {
    // Given a stored choice that has not been loaded yet
    await SecureStore.setItemAsync('lyrics.online-enabled', 'false');

    // When lyrics are looked up straight after launch
    await fetchLyricsForTrack(TRACK);

    // Then nothing is sent to LRCLIB
    expect(requestedHosts).toEqual(['example.com']);
  });

  it('sends nothing online when the choice cannot be read', async () => {
    // Given secure storage that fails to answer
    const failure = new Error('keystore unavailable');
    const read = spyOn(SecureStore, 'getItemAsync').mockRejectedValue(failure);
    const warning = spyOn(console, 'warn').mockImplementation(() => {});

    // When lyrics are looked up
    await fetchLyricsForTrack(TRACK);
    read.mockRestore();

    // Then LRCLIB is not contacted
    expect(requestedHosts).toEqual(['example.com']);
    expect(warning).toHaveBeenCalledWith('Failed to load online lyrics preference', failure);
    warning.mockRestore();
  });
});
