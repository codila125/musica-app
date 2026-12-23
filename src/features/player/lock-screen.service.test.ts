import { describe, expect, it } from 'bun:test';

import type { Track } from '@/shared/types/track';
import { lockScreenMetadata } from './lock-screen.service';

function makeTrack(overrides: Partial<Track> = {}): Track {
  return { id: 'song', uri: 'file:///song.mp3', title: 'Song', durationMs: 1000, ...overrides };
}

describe('lockScreenMetadata', () => {
  it('includes the artist when the track has one', () => {
    // Given a track with an artist
    const track = makeTrack({ artist: 'Band' });

    // When its lock screen metadata is built
    const metadata = lockScreenMetadata(track, null);

    // Then the title and artist are both sent
    expect(metadata).toEqual({ title: 'Song', artist: 'Band' });
  });

  it('omits the artist when the track has none', () => {
    // Given a track without an artist
    const track = makeTrack();

    // When its lock screen metadata is built
    const metadata = lockScreenMetadata(track, null);

    // Then no artist field is sent
    expect(metadata).toEqual({ title: 'Song' });
  });

  it('omits an artist that is only whitespace', () => {
    // Given a track whose artist is blank
    const track = makeTrack({ artist: '   ' });

    // When its lock screen metadata is built
    const metadata = lockScreenMetadata(track, null);

    // Then the blank artist is treated as absent
    expect(metadata).toEqual({ title: 'Song' });
  });

  it('sends the cover file and never the server address', () => {
    // Given a track whose cover address holds a login
    const track = makeTrack({ artworkUrl: 'https://server/cover?ApiKey=secret' });

    // When its metadata is built before and after the cover is on the phone
    const metadata = [
      lockScreenMetadata(track, null),
      lockScreenMetadata(track, 'file:///covers/song.jpg'),
    ];

    // Then only the file is ever sent
    expect(metadata).toEqual([
      { title: 'Song' },
      { title: 'Song', artworkUrl: 'file:///covers/song.jpg' },
    ]);
  });
});
