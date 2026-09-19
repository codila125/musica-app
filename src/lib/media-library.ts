import {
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
    assets.map(async (asset) => {
      const [uri, filename, duration] = await Promise.all([
        asset.getUri(),
        asset.getFilename(),
        asset.getDuration(),
      ]);
      return {
        id: asset.id,
        uri,
        filename,
        durationMs: duration ?? undefined,
      };
    }),
  );
}
