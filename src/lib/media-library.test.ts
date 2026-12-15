import { beforeEach, describe, expect, it, spyOn } from 'bun:test';
import { mockModuleForFile } from '@/lib/mock-module.test-support';

type FakeAssetInfo = {
  readonly uri: string;
  readonly filename: string;
  readonly duration: number | null;
  readonly mediaType: 'audio' | 'photo';
};

type FakeAssetRecord = {
  readonly id: string;
  readonly getInfo: () => Promise<FakeAssetInfo>;
};

let permissionGranted = false;
let requestedPermissionGranted = false;
let assets: readonly FakeAssetRecord[] = [];
let assetInfoById: ReadonlyMap<string, FakeAssetInfo> = new Map();
let constructedAssetIds: string[] = [];
let queryLimit: number | null = null;
let queryOffset: number | null = null;
let queryExecutions = 0;
let metadata = [{ id: 'lightweight', filename: 'lightweight.mp3', duration: 1000 }];

class FakeExpoAsset {
  constructor(readonly id: string) {
    constructedAssetIds.push(id);
  }

  async getInfo(): Promise<FakeAssetInfo> {
    const info = assetInfoById.get(this.id);
    if (!info) throw new Error(`Asset ${this.id} no longer exists`);
    return info;
  }
}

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

  async exeForMetadata() {
    return metadata;
  }

  async exe(): Promise<readonly FakeAssetRecord[]> {
    queryExecutions += 1;
    return assets;
  }
}

await mockModuleForFile('expo-media-library', () => ({
  AssetField: { MEDIA_TYPE: 'mediaType' },
  Asset: FakeExpoAsset,
  MediaType: { AUDIO: 'audio' },
  Query: FakeQuery,
  getPermissionsAsync: async (): Promise<{ granted: boolean }> => ({ granted: permissionGranted }),
  requestPermissionsAsync: async (): Promise<{ granted: boolean }> => ({
    granted: requestedPermissionGranted,
  }),
}));

const {
  fetchAudioAssetMetadata,
  fetchAudioAssets,
  fetchAudioAssetsByIds,
  getAudioPermission,
  requestAudioPermission,
} = await import('./media-library');

beforeEach(() => {
  permissionGranted = false;
  requestedPermissionGranted = false;
  assets = [];
  assetInfoById = new Map();
  constructedAssetIds = [];
  queryLimit = null;
  queryOffset = null;
  queryExecutions = 0;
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
        getInfo: async () => ({
          uri: 'file:///music/one.mp3',
          filename: 'one.mp3',
          duration: null,
          mediaType: 'audio',
        }),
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

  it('fetches saved asset ids in order and skips non-audio assets', async () => {
    // Given saved favorites include audio assets and one non-audio asset
    assetInfoById = new Map([
      [
        'asset-1',
        {
          uri: 'file:///music/one.mp3',
          filename: 'one.mp3',
          duration: 60_000,
          mediaType: 'audio',
        },
      ],
      [
        'asset-2',
        {
          uri: 'file:///music/two.mp3',
          filename: 'two.mp3',
          duration: 120_000,
          mediaType: 'audio',
        },
      ],
      [
        'asset-photo',
        {
          uri: 'file:///photos/photo.jpg',
          filename: 'photo.jpg',
          duration: null,
          mediaType: 'photo',
        },
      ],
    ]);

    // When saved favorite assets are fetched by id
    const records = await fetchAudioAssetsByIds(['asset-2', 'asset-1', 'asset-photo']);

    // Then only matching audio records are returned without querying the full library
    expect(records).toEqual([
      {
        id: 'asset-2',
        uri: 'file:///music/two.mp3',
        filename: 'two.mp3',
        durationMs: 120_000,
      },
      {
        id: 'asset-1',
        uri: 'file:///music/one.mp3',
        filename: 'one.mp3',
        durationMs: 60_000,
      },
    ]);
    expect(constructedAssetIds).toEqual(['asset-2', 'asset-1', 'asset-photo']);
    expect(queryExecutions).toBe(0);
  });

  it('reconciles deleted favorite ids against the current audio library', async () => {
    // Given a saved favorite points to an asset that was deleted outside the app
    assets = [
      {
        id: 'asset-1',
        getInfo: async () => ({
          uri: 'file:///music/one.mp3',
          filename: 'one.mp3',
          duration: 60_000,
          mediaType: 'audio',
        }),
      },
    ];

    assetInfoById = new Map([
      [
        'asset-1',
        { uri: 'file:///music/one.mp3', filename: 'one.mp3', duration: 60_000, mediaType: 'audio' },
      ],
    ]);

    // When the saved favorite ids are resolved
    const warning = spyOn(console, 'warn').mockImplementation(() => {});
    const records = await fetchAudioAssetsByIds(['asset-1', 'asset-deleted']);

    // Then the deleted id is omitted after one library query
    expect(records).toEqual([
      {
        id: 'asset-1',
        uri: 'file:///music/one.mp3',
        filename: 'one.mp3',
        durationMs: 60_000,
      },
    ]);
    expect(queryExecutions).toBe(0);
    expect(warning).toHaveBeenCalledWith(
      'Could not resolve a saved audio asset',
      expect.any(Error),
    );
    warning.mockRestore();
  });
});

describe('lightweight audio search', () => {
  it('returns search metadata without resolving asset files', async () => {
    // Given lightweight metadata available from the native query
    metadata = [{ id: 'lightweight', filename: 'lightweight.mp3', duration: 1000 }];

    // When search metadata is requested
    const result = await fetchAudioAssetMetadata({ offset: 0, limit: 50 });

    // Then it returns the searchable fields without running the full asset query
    expect(result).toEqual([{ id: 'lightweight', filename: 'lightweight.mp3', durationMs: 1000 }]);
    expect(queryExecutions).toBe(0);
  });
});
