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
    const metadata = lockScreenMetadata(track);

    // Then the title and artist are both sent
    expect(metadata).toEqual({ title: 'Song', artist: 'Band' });
  });

  it('omits the artist when the track has none', () => {
    // Given a track without an artist
    const track = makeTrack();

    // When its lock screen metadata is built
    const metadata = lockScreenMetadata(track);

    // Then no artist field is sent
    expect(metadata).toEqual({ title: 'Song' });
  });

  it('omits an artist that is only whitespace', () => {
    // Given a track whose artist is blank
    const track = makeTrack({ artist: '   ' });

    // When its lock screen metadata is built
    const metadata = lockScreenMetadata(track);

    // Then the blank artist is treated as absent
    expect(metadata).toEqual({ title: 'Song' });
  });

  it('includes the artwork only when present', () => {
    // Given one track with artwork and one with an empty artwork url
    const withArtwork = makeTrack({ artworkUrl: 'https://art/song.jpg' });
    const withoutArtwork = makeTrack({ artworkUrl: '' });

    // When their lock screen metadata is built
    const metadata = [lockScreenMetadata(withArtwork), lockScreenMetadata(withoutArtwork)];

    // Then only the real artwork url is sent
    expect(metadata).toEqual([
      { title: 'Song', artworkUrl: 'https://art/song.jpg' },
      { title: 'Song' },
    ]);
  });
});
