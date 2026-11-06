import { afterAll, afterEach, describe, expect, it } from 'bun:test';

import { jellyfinAdapter } from '@/features/jellyfin/jellyfin.adapter';
import type { JellyfinConnection } from '@/features/jellyfin/jellyfin.types';
import { subsonicAdapter } from '@/features/subsonic/subsonic.adapter';
import type { SubsonicConnection } from '@/features/subsonic/subsonic.types';
import { mockModuleForFile } from '@/lib/mock-module.test-support';
import * as secureCredentials from '@/lib/secure-credentials';
import type { Track } from '@/shared/types/track';

const savedConnections = new Map<string, unknown>();

// Other files replace this module too, and Bun keeps module mocks for later files.
await mockModuleForFile('@/lib/secure-credentials', () => ({
  ...secureCredentials,
  loadConnection: async <C>(key: string): Promise<C | null> =>
    (savedConnections.get(key) as C | undefined) ?? null,
}));

const { reportPlay } = await import('./play-report.service');

const JELLYFIN: JellyfinConnection = {
  serverUrl: 'https://jf.example.com',
  userId: 'user-1',
  token: 'token-1',
  deviceId: 'device-1',
};
const SUBSONIC: SubsonicConnection = {
  serverUrl: 'https://music.example.com/navidrome',
  username: 'listener',
  salt: 'salt',
  token: 'token',
};
const PLAYED_AT = 1_700_000_000_000;

const originalFetch = globalThis.fetch;
let requestedUrls: string[] = [];

function makeTrack(id: string, uri: string): Track {
  return { id, uri, title: id, durationMs: 200_000 };
}

function respondOk(): void {
  globalThis.fetch = Object.assign(
    async (input: RequestInfo | URL) => {
      requestedUrls.push(input.toString());
      return new Response(JSON.stringify({ 'subsonic-response': { status: 'ok' } }));
    },
    { preconnect: originalFetch.preconnect },
  );
}

function respondWithStatus(status: number): void {
  globalThis.fetch = Object.assign(async () => new Response('', { status }), {
    preconnect: originalFetch.preconnect,
  });
}

function connectBoth(): void {
  savedConnections.set(jellyfinAdapter.storageKey, JELLYFIN);
  savedConnections.set(subsonicAdapter.storageKey, SUBSONIC);
}

afterEach(() => {
  globalThis.fetch = originalFetch;
  requestedUrls = [];
});

afterAll(() => {
  savedConnections.clear();
});

describe('reportPlay', () => {
  it('reports a Jellyfin track to the Jellyfin server', async () => {
    // Given both servers are connected and the server accepts reports
    connectBoth();
    respondOk();

    // When a track streamed from Jellyfin is reported
    await reportPlay(makeTrack('item-1', 'https://jf.example.com/Audio/item-1/stream'), PLAYED_AT);

    // Then only Jellyfin is told about the play
    expect(requestedUrls.map((url) => new URL(url).pathname)).toEqual(['/UserPlayedItems/item-1']);
  });

  it('reports a Subsonic track to the Subsonic server', async () => {
    // Given both servers are connected and the server accepts reports
    connectBoth();
    respondOk();

    // When a track streamed from Subsonic is reported
    const uri = 'https://music.example.com/navidrome/rest/stream.view?id=song-1';
    await reportPlay(makeTrack('song-1', uri), PLAYED_AT);

    // Then only Subsonic is told about the play
    expect(requestedUrls.map((url) => new URL(url).pathname)).toEqual([
      '/navidrome/rest/scrobble.view',
    ]);
  });

  it('reports nothing for a track stored on the device', async () => {
    // Given both servers are connected
    connectBoth();
    respondOk();

    // When a local file is reported
    await reportPlay(makeTrack('local-1', 'file:///music/local-1.mp3'), PLAYED_AT);

    // Then no server is contacted
    expect(requestedUrls).toEqual([]);
  });

  it('rejects when the server refuses the report', async () => {
    // Given Jellyfin is connected but refuses the request
    connectBoth();
    respondWithStatus(401);

    // When a Jellyfin track is reported
    const report = reportPlay(
      makeTrack('item-1', 'https://jf.example.com/Audio/item-1'),
      PLAYED_AT,
    );

    // Then the failure is surfaced with context
    await expect(report).rejects.toThrow('Could not report the play of item-1');
  });
});
