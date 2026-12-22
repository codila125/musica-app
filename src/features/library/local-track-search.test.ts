import { afterAll, beforeEach, describe, expect, it, spyOn } from 'bun:test';

import type { AudioAssetRecord } from '@/features/library/library.types';
import * as mediaLibrary from '@/lib/media-library';

type AudioPageOptions = {
  readonly offset?: number;
  readonly limit?: number;
};

let audioAssets: readonly AudioAssetRecord[] = [];
let scannedPages: AudioPageOptions[] = [];
let resolvedIds: string[] = [];

const scanSpy = spyOn(mediaLibrary, 'fetchAudioAssetMetadata').mockImplementation(
  async (options: AudioPageOptions = {}) => {
    scannedPages.push(options);
    const offset = options.offset ?? 0;
    return audioAssets.slice(offset, offset + (options.limit ?? audioAssets.length));
  },
);
const resolveSpy = spyOn(mediaLibrary, 'fetchAudioAssetsByIds').mockImplementation(
  async (ids: readonly string[]) => {
    resolvedIds.push(...ids);
    return audioAssets.filter((asset) => ids.includes(asset.id));
  },
);

const { createLocalTrackSearch } = await import('./local-track-search');

function makeAssets(count: number): readonly AudioAssetRecord[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `track-${index + 1}`,
    uri: `file:///music/track-${index + 1}.mp3`,
    filename: `track-${index + 1}.mp3`,
    durationMs: 1000,
  }));
}

const isActive = (): boolean => true;

afterAll(() => {
  scanSpy.mockRestore();
  resolveSpy.mockRestore();
});

beforeEach(() => {
  audioAssets = [];
  scannedPages = [];
  resolvedIds = [];
});

describe('createLocalTrackSearch', () => {
  it('scans the library in large metadata chunks', async () => {
    // Given a library larger than one result page
    audioAssets = makeAssets(120);

    // When the first page of matches is requested
    await createLocalTrackSearch('track').page(0, 50, isActive);

    // Then the library is read in one metadata request
    expect(scannedPages).toEqual([{ offset: 0, limit: 500 }]);
  });

  it('finds songs by their title or artist as well as their file name', async () => {
    // Given tagged songs whose file names say little
    const [first, second, third] = makeAssets(3);
    if (!first || !second || !third) throw new Error('Expected three songs');
    audioAssets = [
      { ...first, title: 'Midnight City' },
      { ...second, artist: 'Midnight Oil' },
      third,
    ];

    // When one word of them is searched for
    const tracks = await createLocalTrackSearch('midnight').page(0, 50, isActive);

    // Then both are found
    expect(tracks.map((track) => track.id)).toEqual(['track-1', 'track-2']);
  });

  it('resolves full details only for the matches a page needs', async () => {
    // Given more matches than fit on one page
    audioAssets = makeAssets(120);

    // When the first page of matches is requested
    const tracks = await createLocalTrackSearch('track').page(0, 50, isActive);

    // Then only that page's assets are resolved
    expect(tracks).toHaveLength(50);
    expect(resolvedIds).toEqual(makeAssets(50).map((asset) => asset.id));
  });

  it('serves the next page from the matches already scanned', async () => {
    // Given a search whose first page has been loaded
    audioAssets = makeAssets(120);
    const search = createLocalTrackSearch('track');
    await search.page(0, 50, isActive);

    // When the second page is requested
    const tracks = await search.page(50, 50, isActive);

    // Then it continues from the scanned matches without reading the library again
    expect(tracks.map((track) => track.id)).toEqual(
      makeAssets(100)
        .slice(50)
        .map((asset) => asset.id),
    );
    expect(scannedPages).toEqual([{ offset: 0, limit: 500 }]);
  });

  it('scans later chunks when earlier ones have no matches', async () => {
    // Given the only match after a full chunk of nonmatching assets
    audioAssets = makeAssets(501);

    // When that track is searched for
    const tracks = await createLocalTrackSearch('track-501').page(0, 50, isActive);

    // Then the later chunk is scanned and the match is returned
    expect(scannedPages).toEqual([
      { offset: 0, limit: 500 },
      { offset: 500, limit: 500 },
    ]);
    expect(tracks.map((track) => track.id)).toEqual(['track-501']);
  });

  it('stops scanning once the search is no longer active', async () => {
    // Given a search that is abandoned while its first chunk loads
    audioAssets = makeAssets(1001);

    // When the first chunk resolves
    const tracks = await createLocalTrackSearch('missing').page(0, 50, () => false);

    // Then no further chunks are read and no tracks are returned
    expect(scannedPages).toEqual([{ offset: 0, limit: 500 }]);
    expect(tracks).toEqual([]);
  });
});
