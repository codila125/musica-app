import { beforeEach, describe, expect, it, mock } from 'bun:test';

type FakeAsset = {
  readonly id: string;
  readonly getUri: () => Promise<string>;
  readonly getFilename: () => Promise<string>;
  readonly getDuration: () => Promise<number | null>;
};

let permissionGranted = false;
let requestedPermissionGranted = false;
let assets: readonly FakeAsset[] = [];
let queryLimit: number | null = null;
let queryOffset: number | null = null;

class FakeQuery {
  eq(): this {
    return this;
  }

  limit(value: number): this {
    queryLimit = value;
    return this;
  }

  offset(value: number): this {
    queryOffset = value;
    return this;
  }

  async exe(): Promise<readonly FakeAsset[]> {
    return assets;
  }
}

mock.module('expo-media-library', () => ({
  AssetField: { MEDIA_TYPE: 'mediaType' },
  MediaType: { AUDIO: 'audio' },
  Query: FakeQuery,
  getPermissionsAsync: async (): Promise<{ granted: boolean }> => ({ granted: permissionGranted }),
  requestPermissionsAsync: async (): Promise<{ granted: boolean }> => ({
    granted: requestedPermissionGranted,
  }),
}));

const { fetchAudioAssets, getAudioPermission, requestAudioPermission } = await import(
  './media-library'
);

beforeEach(() => {
  permissionGranted = false;
  requestedPermissionGranted = false;
  assets = [];
  queryLimit = null;
  queryOffset = null;
});

describe('media library', () => {
  it('returns the current audio permission', async () => {
    // Given audio permission is granted
    permissionGranted = true;

    // When permission is checked
    const granted = await getAudioPermission();

    // Then the granted state is returned
    expect(granted).toBe(true);
  });

  it('returns the requested audio permission', async () => {
    // Given the user grants the requested permission
    requestedPermissionGranted = true;

    // When permission is requested
    const granted = await requestAudioPermission();

    // Then the granted state is returned
    expect(granted).toBe(true);
  });

  it('maps queried audio assets to SDK-free records', async () => {
    // Given one audio asset with no duration
    assets = [
      {
        id: 'asset-1',
        getUri: async () => 'file:///music/one.mp3',
        getFilename: async () => 'one.mp3',
        getDuration: async () => null,
      },
    ];

    // When audio assets are fetched
    const records = await fetchAudioAssets();

    // Then the asset is mapped without exposing the SDK object
    expect(records).toEqual([
      {
        id: 'asset-1',
        uri: 'file:///music/one.mp3',
        filename: 'one.mp3',
        durationMs: undefined,
      },
    ]);
  });

  it('passes pagination to the media library query', async () => {
    // Given a requested local page

    // When audio assets are fetched for that page
    await fetchAudioAssets({ offset: 50, limit: 25 });

    // Then the native query receives the same page boundaries
    expect({ offset: queryOffset, limit: queryLimit }).toEqual({ offset: 50, limit: 25 });
  });
});
