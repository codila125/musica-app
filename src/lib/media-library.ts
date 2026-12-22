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

import { fetchAudioTags } from './audio-tags';

const AUDIO: readonly ['audio'] = ['audio'];
/** Shorter files are the sounds of other apps, such as notifications and ringtones, not music. */
const SHORTEST_SONG_MS = 20_000;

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

function musicQuery({ offset, limit }: AudioAssetPage): Query {
  const query = new Query()
    .eq(AssetField.MEDIA_TYPE, MediaType.AUDIO)
    .gte(AssetField.DURATION, SHORTEST_SONG_MS);
  if (offset !== undefined) query.offset(offset);
  if (limit !== undefined) query.limit(limit);
  return query;
}

async function withTags<T extends { readonly id: string }>(
  records: readonly T[],
): Promise<readonly T[]> {
  const tags = await fetchAudioTags(records.map((record) => record.id));
  return records.map((record) => ({ ...record, ...tags[record.id] }));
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
  const assets = await musicQuery(page).exe();
  return withTags(
    await Promise.all(
      assets.map(async (asset) => toAudioAssetRecord(asset.id, await asset.getInfo())),
    ),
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
  return withTags(
    results.flatMap((result) =>
      result.status === 'fulfilled' && result.value ? [result.value] : [],
    ),
  );
}

export async function fetchAudioAssetMetadata(
  page: AudioAssetPage = {},
): Promise<readonly Omit<AudioAssetRecord, 'uri'>[]> {
  const metadata = await musicQuery(page).exeForMetadata();
  return withTags(
    metadata.map((asset) => ({
      id: asset.id,
      filename: asset.filename ?? '',
      durationMs: asset.duration ?? undefined,
    })),
  );
}
