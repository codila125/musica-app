import { describe, expect, it } from 'bun:test';
import { toTrack, toTracks } from './library.service';
import type { AudioAssetRecord } from './library.types';

function makeAssetRecord(overrides: Partial<AudioAssetRecord> = {}): AudioAssetRecord {
  return {
    id: 'asset-1',
    uri: 'file:///music/song.mp3',
    filename: 'song.mp3',
    durationMs: 1000,
    ...overrides,
  };
}

describe('toTrack', () => {
  it('prefers the title and artist written in the file', () => {
    // Given a tagged file with an unhelpful name
    const record = makeAssetRecord({ filename: '01.mp3', title: 'Midnight City', artist: 'M83' });

    // When it is mapped to a track
    const track = toTrack(record);

    // Then it is called what its tags say
    expect(track).toMatchObject({ title: 'Midnight City', artist: 'M83' });
  });

  it('derives the title from the filename without extension', () => {
    // Given an asset record with a filename that has an extension
    const record = makeAssetRecord({ filename: 'Midnight City.mp3' });

    // When it is mapped to a track
    const track = toTrack(record);

    // Then the title drops the extension
    expect(track.title).toBe('Midnight City');
  });

  it('derives an uppercase format from the filename extension', () => {
    // Given an asset record with a lowercase extension
    const record = makeAssetRecord({ filename: 'Midnight City.flac' });

    // When it is mapped to a track
    const track = toTrack(record);

    // Then the format is the uppercased extension
    expect(track.format).toBe('FLAC');
  });

  it('leaves format undefined when the filename has no extension', () => {
    // Given a filename without a dot
    const record = makeAssetRecord({ filename: 'untitled' });

    // When it is mapped to a track
    const track = toTrack(record);

    // Then it carries no format
    expect(track.format).toBeUndefined();
  });

  it('keeps the full filename as title when there is no extension', () => {
    // Given a filename without a dot
    const record = makeAssetRecord({ filename: 'untitled' });

    // When it is mapped to a track
    const track = toTrack(record);

    // Then the title is the whole filename
    expect(track.title).toBe('untitled');
  });

  it('maps a missing duration to zero', () => {
    // Given an asset record with no duration
    const record = makeAssetRecord({ durationMs: undefined });

    // When it is mapped to a track
    const track = toTrack(record);

    // Then the duration is zero
    expect(track.durationMs).toBe(0);
  });

  it('carries the id and uri through unchanged', () => {
    // Given an asset record with a known id and uri
    const record = makeAssetRecord({ id: 'abc', uri: 'file:///a.mp3' });

    // When it is mapped to a track
    const track = toTrack(record);

    // Then id and uri are preserved
    expect(track.id).toBe('abc');
    expect(track.uri).toBe('file:///a.mp3');
  });
});

describe('toTracks', () => {
  it('maps a list preserving order', () => {
    // Given three asset records in a set order
    const records = [
      makeAssetRecord({ id: '1', filename: 'a.mp3' }),
      makeAssetRecord({ id: '2', filename: 'b.mp3' }),
      makeAssetRecord({ id: '3', filename: 'c.mp3' }),
    ];

    // When the list is mapped
    const tracks = toTracks(records);

    // Then order and titles are preserved
    expect(tracks.map((track) => track.id)).toEqual(['1', '2', '3']);
    expect(tracks.map((track) => track.title)).toEqual(['a', 'b', 'c']);
  });
});
