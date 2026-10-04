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
  const results = await Promise.allSettled(
    assetIds.map(async (id) => {
      const info = await new Asset(id).getInfo();
      return info.mediaType === MediaType.AUDIO ? toAudioAssetRecord(id, info) : null;
    }),
  );
  for (const result of results) {
    if (result.status === 'rejected')
      console.warn('Could not resolve a saved audio asset', result.reason);
  }
  return results.flatMap((result) =>
    result.status === 'fulfilled' && result.value ? [result.value] : [],
  );
}

export async function fetchAudioAssetMetadata(
  page: AudioAssetPage = {},
): Promise<readonly Omit<AudioAssetRecord, 'uri'>[]> {
  const query = new Query().eq(AssetField.MEDIA_TYPE, MediaType.AUDIO);
  if (page.offset !== undefined) query.offset(page.offset);
  if (page.limit !== undefined) query.limit(page.limit);
  const metadata = await query.exeForMetadata();
  return metadata.map((asset) => ({
    id: asset.id,
    filename: asset.filename ?? '',
    durationMs: asset.duration ?? undefined,
  }));
}
