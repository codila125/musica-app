import { fetchAudioAssetMetadata, fetchAudioAssetsByIds } from '@/lib/media-library';
import type { Track } from '@/shared/types/track';

import { toTracks } from './library.service';

/** Metadata reads are cheap, so each native scan covers many result pages. */
const SCAN_CHUNK_SIZE = 500;

export type LocalTrackSearch = {
  readonly query: string;
  readonly page: (
    offset: number,
    limit: number,
    isActive: () => boolean,
  ) => Promise<readonly Track[]>;
};

/**
 * Searches local file names, titles and artists for `query` (already trimmed and lowercased),
 * resolving full asset details only for the matches a requested page needs.
 */
export function createLocalTrackSearch(query: string): LocalTrackSearch {
  const matchingTracks: Track[] = [];
  let unresolvedIds: readonly string[] = [];
  let scanOffset = 0;
  let hasMoreSource = true;

  async function scanNextChunk(): Promise<void> {
    const assets = await fetchAudioAssetMetadata({ offset: scanOffset, limit: SCAN_CHUNK_SIZE });
    unresolvedIds = assets
      .filter(({ filename, title, artist }) =>
        [filename, title, artist].some((text) => text?.toLowerCase().includes(query)),
      )
      .map((asset) => asset.id);
    scanOffset += assets.length;
    hasMoreSource = assets.length === SCAN_CHUNK_SIZE;
  }

  async function resolveMatches(count: number): Promise<void> {
    const ids = unresolvedIds.slice(0, count);
    unresolvedIds = unresolvedIds.slice(ids.length);
    matchingTracks.push(...toTracks(await fetchAudioAssetsByIds(ids)));
  }

  return {
    query,
    page: async (offset, limit, isActive) => {
      const endOffset = offset + limit;
      while (matchingTracks.length < endOffset && (unresolvedIds.length > 0 || hasMoreSource)) {
        if (unresolvedIds.length > 0) {
          await resolveMatches(endOffset - matchingTracks.length);
        } else {
          await scanNextChunk();
        }
        if (!isActive()) return [];
      }
      return matchingTracks.slice(offset, endOffset);
    },
  };
}
