import { mock } from 'bun:test';

let downloadCalls = 0;
let holdDownload = false;
let releaseDownload: (() => void) | undefined;
let downloadError: Error | null = null;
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

  write(value: string): void {
    files.set(this.uri, this);
    contents.set(this.uri, value);
    this.exists = true;
  }

  textSync(): string {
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

  async copy(destination: FakeFile): Promise<void> {
    files.set(destination.uri, destination);
    destination.exists = true;
  }

  static async downloadFileAsync(_url: string, destination: FakeFile): Promise<FakeFile> {
    downloadCalls += 1;
    files.set(destination.uri, destination);
    destination.exists = true;
    if (holdDownload) {
      await new Promise<void>((resolve) => {
        releaseDownload = resolve;
      });
    }
    if (downloadError !== null) throw downloadError;
    return new FakeFile(destination.uri);
  }
}

mock.module('expo-file-system', () => ({
  Directory: FakeDirectory,
  File: FakeFile,
  Paths: { cache: new FakeDirectory('file:///cache') },
}));

export const trackCacheTestState = {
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
  get downloadError(): Error | null {
    return downloadError;
  },
  set downloadError(value: Error | null) {
    downloadError = value;
  },
};

export const fakeFiles = files;
export const originalFetch = globalThis.fetch;
export const trackCache = await import('./track-cache');

export function resetFileSystem(): void {
  trackCacheTestState.holdDownload = false;
  trackCacheTestState.releaseDownload = undefined;
  trackCacheTestState.downloadError = null;
  trackCacheTestState.downloadCalls = 0;
  files.clear();
  contents.clear();
  globalThis.fetch = Object.assign(async () => new Response('', { status: 404 }), {
    preconnect: originalFetch.preconnect,
  });
  trackCache.markCachedTrackActive(null);
}
