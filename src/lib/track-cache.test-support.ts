import { mockModuleForFile } from '@/lib/mock-module.test-support';

let downloadCalls = 0;
let holdDownload = false;
let releaseDownload: (() => void) | undefined;
let downloadError: Error | null = null;
let downloadedText: string | null = null;
const requestedUrls: string[] = [];
const pendingDownloads = new Map<string, () => void>();
let activeDownloads = 0;
let peakActiveDownloads = 0;
const files = new Map<string, FakeFile>();
const contents = new Map<string, string>();

function resolveUri(uris: (string | FakeDirectory | FakeFile)[]): string {
  const [first, ...rest] = uris;
  let uri = typeof first === 'string' ? first : (first?.uri ?? '');
  for (const part of rest) {
    uri = `${uri.replace(/\/$/, '')}/${typeof part === 'string' ? part : part.uri}`;
  }
  return uri;
}

class FakeDirectory {
  readonly uri: string;
  readonly exists = true;

  constructor(...uris: (string | FakeDirectory)[]) {
    this.uri = resolveUri(uris);
  }

  create(): void {}

  list(): FakeFile[] {
    const prefix = `${this.uri}/`;
    return [...files.values()].filter(
      (file) => file.uri.startsWith(prefix) && !file.uri.slice(prefix.length).includes('/'),
    );
  }
}

export class FakeFile {
  readonly uri: string;
  readonly name: string;
  readonly size = 2048;
  exists: boolean;

  constructor(...uris: (string | FakeDirectory | FakeFile)[]) {
    this.uri = resolveUri(uris);
    this.name = this.uri.split('/').at(-1) ?? '';
    this.exists = files.has(this.uri);
  }

  delete(): void {
    files.delete(this.uri);
    contents.delete(this.uri);
    this.exists = false;
  }

  create(): void {
    files.set(this.uri, this);
    this.exists = true;
  }

  writeSync(value: string): void {
    files.set(this.uri, this);
    contents.set(this.uri, value);
    this.exists = true;
  }

  textSync(): string {
    return contents.get(this.uri) ?? '';
  }

  async text(): Promise<string> {
    return contents.get(this.uri) ?? '';
  }

  async move(destination: FakeFile): Promise<void> {
    if (!files.has(this.uri)) throw new Error('source file is missing');
    files.delete(this.uri);
    const value = contents.get(this.uri);
    contents.delete(this.uri);
    files.set(destination.uri, destination);
    if (value !== undefined) contents.set(destination.uri, value);
    destination.exists = true;
  }

  moveSync(destination: FakeFile): void {
    void this.move(destination);
  }

  async copy(destination: FakeFile): Promise<void> {
    files.set(destination.uri, destination);
    destination.exists = true;
  }

  static async downloadFileAsync(
    url: string,
    destination: FakeFile,
    options?: { signal?: AbortSignal },
  ): Promise<FakeFile> {
    downloadCalls += 1;
    requestedUrls.push(url);
    activeDownloads += 1;
    peakActiveDownloads = Math.max(peakActiveDownloads, activeDownloads);
    files.set(destination.uri, destination);
    destination.exists = true;
    try {
      if (options?.signal?.aborted) throw new DOMException('Cancelled', 'AbortError');
      if (holdDownload) {
        await new Promise<void>((resolve, reject) => {
          const abort = (): void => reject(new DOMException('Cancelled', 'AbortError'));
          const release = (): void => {
            options?.signal?.removeEventListener('abort', abort);
            resolve();
          };
          options?.signal?.addEventListener('abort', abort, { once: true });
          releaseDownload = release;
          pendingDownloads.set(url, release);
        });
      }
      if (downloadError !== null) throw downloadError;
      if (downloadedText !== null) contents.set(destination.uri, downloadedText);
      return new FakeFile(destination.uri);
    } finally {
      activeDownloads -= 1;
      pendingDownloads.delete(url);
    }
  }
}

/** Backs expo-file-system with the in-memory fakes for the calling test file. */
export function mockFileSystem(): Promise<void> {
  return mockModuleForFile('expo-file-system', () => ({
    Directory: FakeDirectory,
    File: FakeFile,
    Paths: {
      cache: new FakeDirectory('file:///cache'),
      document: new FakeDirectory('file:///documents'),
    },
  }));
}

type TrackCacheTestState = {
  readonly requestedUrls: string[];
  readonly pendingDownloads: Map<string, () => void>;
  readonly activeDownloads: number;
  readonly peakActiveDownloads: number;
  downloadCalls: number;
  holdDownload: boolean;
  releaseDownload: (() => void) | undefined;
  downloadError: Error | null;
  /** What the server sends in place of a song. */
  downloadedText: string | null;
};

export const trackCacheTestState: TrackCacheTestState = {
  requestedUrls,
  pendingDownloads,
  get activeDownloads(): number {
    return activeDownloads;
  },
  get peakActiveDownloads(): number {
    return peakActiveDownloads;
  },
  get downloadCalls(): number {
    return downloadCalls;
  },
  set downloadCalls(value: number) {
    downloadCalls = value;
  },
  get holdDownload(): boolean {
    return holdDownload;
  },
  set holdDownload(value: boolean) {
    holdDownload = value;
  },
  get releaseDownload(): (() => void) | undefined {
    return releaseDownload;
  },
  set releaseDownload(value: (() => void) | undefined) {
    releaseDownload = value;
  },
  get downloadedText(): string | null {
    return downloadedText;
  },
  set downloadedText(value: string | null) {
    downloadedText = value;
  },
  get downloadError(): Error | null {
    return downloadError;
  },
  set downloadError(value: Error | null) {
    downloadError = value;
  },
};

export const fakeFiles: Map<string, FakeFile> = files;
export const originalFetch: typeof fetch = globalThis.fetch;
export const trackCache: typeof import('./track-cache') = await import('./track-cache');

export function resetFileSystem(): void {
  trackCacheTestState.holdDownload = false;
  trackCacheTestState.releaseDownload = undefined;
  trackCacheTestState.downloadError = null;
  trackCacheTestState.downloadedText = null;
  trackCacheTestState.downloadCalls = 0;
  requestedUrls.length = 0;
  pendingDownloads.clear();
  activeDownloads = 0;
  peakActiveDownloads = 0;
  files.clear();
  contents.clear();
  trackCache.refreshDownloadedTracks();
  globalThis.fetch = Object.assign(async () => new Response('', { status: 404 }), {
    preconnect: originalFetch.preconnect,
  });
  trackCache.markCachedTrackActive(null);
}
