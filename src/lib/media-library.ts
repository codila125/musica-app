import type { AssetInfo } from 'expo-media-library';
import {
  Asset,
  AssetField,
  getPermissionsAsync,
  MediaType,
  Query,
  requestPermissionsAsync,
} from 'expo-media-library';

import type { AudioAssetRecord } from '@/features/library/library.types';

const AUDIO: readonly ['audio'] = ['audio'];

export type AudioAssetPage = {
  readonly offset?: number;
  readonly limit?: number;
};

function toAudioAssetRecord(id: string, info: AssetInfo): AudioAssetRecord {
  return {
    id,
    uri: info.uri,
    filename: info.filename,
    durationMs: info.duration ?? undefined,
  };
}

export async function getAudioPermission(): Promise<boolean> {
  const response = await getPermissionsAsync(false, [...AUDIO]);
  return response.granted;
}

export async function requestAudioPermission(): Promise<boolean> {
  const response = await requestPermissionsAsync(false, [...AUDIO]);
  return response.granted;
}

export async function fetchAudioAssets(
  page: AudioAssetPage = {},
): Promise<readonly AudioAssetRecord[]> {
  const query = new Query().eq(AssetField.MEDIA_TYPE, MediaType.AUDIO);
  if (page.offset !== undefined) query.offset(page.offset);
  if (page.limit !== undefined) query.limit(page.limit);

  const assets = await query.exe();

  return Promise.all(
    assets.map(async (asset) => toAudioAssetRecord(asset.id, await asset.getInfo())),
  );
}

export async function fetchAudioAssetsByIds(
  assetIds: readonly string[],
): Promise<readonly AudioAssetRecord[]> {
  try {
    const results = await Promise.all(
      assetIds.map(async (id) => {
        const asset = new Asset(id);
        const info = await asset.getInfo();
        if (info.mediaType !== MediaType.AUDIO) return null;
        return toAudioAssetRecord(asset.id, info);
      }),
    );

    return results.flatMap((record) => (record ? [record] : []));
  } catch {
    // Saved favorites can outlive assets deleted outside the app; the query omits stale ids.
    const recordsById = new Map((await fetchAudioAssets()).map((record) => [record.id, record]));
    return assetIds.flatMap((id) => {
      const record = recordsById.get(id);
      return record ? [record] : [];
    });
  }
}
