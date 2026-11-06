import { afterEach, beforeEach, describe, expect, it } from 'bun:test';

import type { AudioAssetRecord } from '@/features/library/library.types';
import { mockModuleForFile } from '@/lib/mock-module.test-support';

let audioAssets: readonly AudioAssetRecord[] = [];
let savedConnection: unknown = null;
const originalFetch = globalThis.fetch;
const mediaLibrary = { ...(await import('@/lib/media-library')) };
const secureCredentials = { ...(await import('@/lib/secure-credentials')) };

await mockModuleForFile('@/lib/media-library', () => ({
  ...mediaLibrary,
  fetchAudioAssetMetadata: async () => audioAssets,
  fetchAudioAssetsByIds: async (ids: readonly string[]) =>
    audioAssets.filter((asset) => ids.includes(asset.id)),
}));

await mockModuleForFile('@/lib/secure-credentials', () => ({
  ...secureCredentials,
  loadConnection: async <C>(): Promise<C | null> => savedConnection as C | null,
}));

const { fetchRandomTracks, RANDOM_QUEUE_SIZE } = await import('./random-tracks.service');

function makeAsset(id: string): AudioAssetRecord {
  return { id, uri: `file:///music/${id}.mp3`, filename: `${id}.mp3`, durationMs: 1_000 };
}

beforeEach(() => {
  audioAssets = [];
  savedConnection = null;
});

afterEach(() => {
  globalThis.fetch = originalFetch;
});

function respondWithCapturedUrl(body: unknown): () => URL {
  let requestedUrl = '';
  globalThis.fetch = Object.assign(
    async (input: RequestInfo | URL) => {
      requestedUrl = input.toString();
      return new Response(JSON.stringify(body), { status: 200 });
    },
    { preconnect: originalFetch.preconnect },
  );
  return () => new URL(requestedUrl);
}

describe('fetchRandomTracks', () => {
  it('returns local files other than the current track', async () => {
    // Given three local files where the first is playing
    audioAssets = [makeAsset('a'), makeAsset('b'), makeAsset('c')];

    // When random local tracks are fetched
    const tracks = await fetchRandomTracks('local', 'a');

    // Then the other files come back as playable tracks
    expect(tracks.map((track) => track.id).sort()).toEqual(['b', 'c']);
    expect(tracks.every((track) => track.uri.startsWith('file:///music/'))).toBe(true);
  });

  it('caps local tracks at the random queue size', async () => {
    // Given more local files than fit in a random queue
    audioAssets = Array.from({ length: RANDOM_QUEUE_SIZE + 5 }, (_, index) =>
      makeAsset(`${index}`),
    );

    // When random local tracks are fetched
    const tracks = await fetchRandomTracks('local', null);

    // Then only a queue's worth is returned
    expect(tracks).toHaveLength(RANDOM_QUEUE_SIZE);
  });

  it('asks the server for a queue of random tracks, dropping the current one', async () => {
    // Given Jellyfin's random picks include the playing track
    savedConnection = {
      serverUrl: 'https://jf.example.com',
      userId: 'user-1',
      token: 'token-1',
      deviceId: 'device-1',
    };
    const requestedUrl = respondWithCapturedUrl({
      Items: [
        { Id: 'playing', Name: 'Playing' },
        { Id: 'other', Name: 'Other' },
      ],
    });

    // When random Jellyfin tracks are fetched
    const tracks = await fetchRandomTracks('jellyfin', 'playing');

    // Then a full queue was requested and the playing track is left out
    expect(requestedUrl().searchParams.get('Limit')).toBe(String(RANDOM_QUEUE_SIZE));
    expect(tracks.map((track) => track.id)).toEqual(['other']);
  });

  it('rejects when the server request fails', async () => {
    // Given a Subsonic connection whose server rejects requests
    savedConnection = {
      serverUrl: 'https://sonic.example.com',
      username: 'ana',
      salt: 's',
      token: 't',
    };
    globalThis.fetch = Object.assign(async () => new Response(null, { status: 500 }), {
      preconnect: originalFetch.preconnect,
    });

    // When random Subsonic tracks are fetched
    const tracks = fetchRandomTracks('subsonic', null);

    // Then the failure surfaces to the caller
    await expect(tracks).rejects.toThrow();
  });
});
