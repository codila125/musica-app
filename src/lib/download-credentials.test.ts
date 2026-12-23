import { afterEach, describe, expect, it, spyOn } from 'bun:test';
import { mockSecureStore } from '@/lib/secure-store.test-support';
import type { Track } from '@/shared/types/track';
import {
  FakeFile,
  mockFileSystem,
  originalFetch,
  resetFileSystem,
  trackCache,
} from './track-cache.test-support';

await mockSecureStore();
await mockFileSystem();
const SecureStore = await import('expo-secure-store');

const MANIFEST_URI = 'file:///documents/downloads.json';
const SUBSONIC_AUTH = 'u=sam&t=subsonic-token&s=subsonic-salt&v=1.16.1&c=musica&f=json';

const JELLYFIN_TRACK: Track = {
  id: 'jellyfin-1',
  uri: 'https://jelly.example.com/Audio/1/stream?static=true&ApiKey=jellyfin-token&deviceId=d1',
  artworkUrl:
    'https://jelly.example.com/Items/1/Images/Primary?fillHeight=88&ApiKey=jellyfin-token',
  lyricsUri: 'https://jelly.example.com/Audio/1/Lyrics?ApiKey=jellyfin-token&deviceId=d1',
  title: 'Jellyfin song',
  durationMs: 1,
  lyrics: 'Lyrics',
};

const SUBSONIC_TRACK: Track = {
  id: 'subsonic-1',
  uri: `https://sonic.example.com/rest/stream.view?id=1&${SUBSONIC_AUTH}`,
  artworkUrl: `https://sonic.example.com/rest/getCoverArt.view?id=c%201&size=88&${SUBSONIC_AUTH}`,
  lyricsUri: `https://sonic.example.com/rest/getLyrics.view?${SUBSONIC_AUTH}&title=Song`,
  title: 'Subsonic song',
  durationMs: 1,
  lyrics: 'Lyrics',
};

function manifestText(): string {
  return new FakeFile(MANIFEST_URI).textSync();
}

afterEach(() => {
  globalThis.fetch = originalFetch;
});

describe('downloaded track credentials', () => {
  it('keeps server tokens out of the downloads file', async () => {
    // Given an empty offline library
    resetFileSystem();

    // When songs from both kinds of server are downloaded
    await trackCache.downloadTrack(JELLYFIN_TRACK);
    await trackCache.downloadTrack(SUBSONIC_TRACK);

    // Then the plain file holds the songs without any token
    expect(manifestText()).toContain('Subsonic song');
    expect(manifestText()).not.toContain('jellyfin-token');
    expect(manifestText()).not.toContain('subsonic-token');
    expect(manifestText()).not.toContain('subsonic-salt');
  });

  it('restores the exact server addresses when the downloads are read again', async () => {
    // Given downloaded songs from both kinds of server
    resetFileSystem();
    await trackCache.downloadTrack(JELLYFIN_TRACK);
    await trackCache.downloadTrack(SUBSONIC_TRACK);

    // When the downloads are read back from disk
    trackCache.refreshDownloadedTracks();
    const tracks = trackCache.getDownloadedTracks();

    // Then covers and lyrics still point at the authenticated addresses
    expect(tracks).toMatchObject([JELLYFIN_TRACK, SUBSONIC_TRACK]);
  });

  it('cleans a downloads file saved by an earlier version', async () => {
    // Given a downloads file that still holds a token
    resetFileSystem();
    await trackCache.downloadTrack(JELLYFIN_TRACK);
    new FakeFile(MANIFEST_URI).writeSync(JSON.stringify([JELLYFIN_TRACK]));

    // When the downloads are read
    trackCache.refreshDownloadedTracks();
    const tracks = trackCache.getDownloadedTracks();

    // Then the song is unchanged and the file no longer holds the token
    expect(tracks).toMatchObject([JELLYFIN_TRACK]);
    expect(manifestText()).not.toContain('jellyfin-token');
  });

  it('keeps downloads listed when an earlier file cannot be cleaned', async () => {
    // Given an earlier downloads file on storage that rejects writes
    resetFileSystem();
    await trackCache.downloadTrack(JELLYFIN_TRACK);
    new FakeFile(MANIFEST_URI).writeSync(JSON.stringify([JELLYFIN_TRACK]));
    const failure = new Error('disk full');
    const write = spyOn(FakeFile.prototype, 'writeSync').mockImplementation(() => {
      throw failure;
    });
    const warning = spyOn(console, 'warn').mockImplementation(() => {});

    // When the downloads are read
    trackCache.refreshDownloadedTracks();
    const tracks = trackCache.getDownloadedTracks();
    write.mockRestore();

    // Then the song is still available offline
    expect(tracks).toMatchObject([JELLYFIN_TRACK]);
    expect(warning).toHaveBeenCalledWith('Failed to clean the downloads file', failure);
    warning.mockRestore();
  });

  it('forgets a login once its last download is removed', async () => {
    // Given one downloaded song from each server
    resetFileSystem();
    await trackCache.downloadTrack(JELLYFIN_TRACK);
    await trackCache.downloadTrack(SUBSONIC_TRACK);

    // When the only Jellyfin download is removed
    trackCache.removeDownloadedTrack(JELLYFIN_TRACK);

    // Then secure storage keeps only the login still in use
    const stored = SecureStore.getItem('downloads.credentials');
    expect(stored).not.toContain('jellyfin-token');
    expect(stored).toContain('subsonic-token');
  });

  it('keeps downloads listed when the stored logins are unreadable', async () => {
    // Given a downloaded song whose stored login is corrupt
    resetFileSystem();
    await trackCache.downloadTrack(JELLYFIN_TRACK);
    SecureStore.setItem('downloads.credentials', '{invalid');
    const warning = spyOn(console, 'warn').mockImplementation(() => {});

    // When the downloads are read
    trackCache.refreshDownloadedTracks();
    const tracks = trackCache.getDownloadedTracks();

    // Then the song is still available offline
    expect(tracks).toMatchObject([{ id: 'jellyfin-1', title: 'Jellyfin song' }]);
    expect(warning).toHaveBeenCalledWith('Failed to read download credentials', expect.any(Error));
    warning.mockRestore();
  });

  it('never writes tokens to the file when secure storage fails', async () => {
    // Given secure storage that rejects writes
    resetFileSystem();
    const failure = new Error('keystore unavailable');
    const write = spyOn(SecureStore, 'setItem').mockImplementation(() => {
      throw failure;
    });
    const warning = spyOn(console, 'warn').mockImplementation(() => {});

    // When a song is downloaded
    await trackCache.downloadTrack(JELLYFIN_TRACK);
    write.mockRestore();

    // Then the song is saved without its token
    expect(manifestText()).toContain('Jellyfin song');
    expect(manifestText()).not.toContain('jellyfin-token');
    expect(warning).toHaveBeenCalledWith('Failed to save download credentials', failure);
    warning.mockRestore();
  });
});
