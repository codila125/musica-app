import { describe, expect, it } from 'bun:test';

import { makeTrack } from '@/shared/types/track.test-support';

import { albumDetails, artistDetails } from './browse-details';

const TRACKS = [
  makeTrack({ id: 'a', artist: 'Joni Mitchell' }),
  makeTrack({ id: 'b', artist: 'Joni Mitchell' }),
];

describe('albumDetails', () => {
  it('names the artist, year and number of songs', () => {
    // Given two loaded songs and what the server lists about the album
    const summary = { id: 'album-1', name: 'Blue', artist: 'Joni Mitchell', year: 1971 };

    // When the line is written
    const details = albumDetails(TRACKS, summary);

    // Then it has all three
    expect(details).toBe('Joni Mitchell · 1971 · 2 songs');
  });

  it('takes the artist from the songs when the server lists nothing', () => {
    // Given two songs by one artist and nothing else known

    // When the line is written
    const details = albumDetails(TRACKS, null);

    // Then it names their artist and leaves the year out
    expect(details).toBe('Joni Mitchell · 2 songs');
  });

  it('names no artist when the songs have different ones', () => {
    // Given songs by two artists
    const tracks = [...TRACKS, makeTrack({ id: 'c', artist: 'James Taylor' })];

    // When the line is written
    const details = albumDetails(tracks, null);

    // Then only their number is given
    expect(details).toBe('3 songs');
  });
});

describe('artistDetails', () => {
  it('counts one album and one song', () => {
    // Given an artist with one of each
    const detail = { albums: [{ id: 'al', name: 'Blue' }], tracks: [makeTrack()] };

    // When the line is written
    const details = artistDetails(detail);

    // Then neither is plural
    expect(details).toBe('1 album · 1 song');
  });

  it('is empty before anything is known', () => {
    // Given nothing loaded

    // When the line is written
    const details = artistDetails({ albums: [], tracks: [] });

    // Then there is nothing to say
    expect(details).toBe('');
  });
});
