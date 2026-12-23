import { afterEach, describe, expect, it } from 'bun:test';

import { silenceExpectedWarnings } from '@/lib/console.test-support';
import {
  mockFileSystem,
  resetFileSystem,
  trackCacheTestState,
} from '@/lib/track-cache.test-support';
import { makeTrack } from '@/shared/types/track.test-support';

await mockFileSystem();
const { savedCoverUri, saveCover } = await import('./cover-files');

silenceExpectedWarnings();

const TRACK = makeTrack({
  id: 'covered',
  uri: 'https://server/song',
  artworkUrl: 'https://server/cover?size=88&t=secret',
});

afterEach(resetFileSystem);

describe('cover files', () => {
  it('saves a large cover on the phone', async () => {
    // Given a song whose list cover is small
    expect(savedCoverUri(TRACK)).toBeNull();

    // When its cover is saved
    const uri = await saveCover(TRACK);

    // Then a larger one was loaded, and its file does not name the login
    expect(trackCacheTestState.requestedUrls.at(-1)).toContain('size=480');
    expect(uri).toStartWith('file:///');
    expect(uri).not.toContain('secret');
    expect(savedCoverUri(TRACK)).toBe(uri);
  });

  it('goes without a cover when it does not load', async () => {
    // Given a server that does not answer
    trackCacheTestState.downloadError = new Error('offline');

    // When the cover is saved
    const uri = await saveCover(TRACK);

    // Then there is none
    expect(uri).toBeNull();
  });
});
