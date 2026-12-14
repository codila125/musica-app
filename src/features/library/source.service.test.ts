import { describe, expect, it } from 'bun:test';

import type { MusicSource } from '@/features/library/library.types';
import { buildAvailableSources, isMusicSource, resolveActiveSource } from './source.service';

describe('isMusicSource', () => {
  it('accepts a known source value', () => {
    // Given a valid source string
    const value: unknown = 'jellyfin';

    // When it is checked
    const result = isMusicSource(value);

    // Then it is recognised
    expect(result).toBe(true);
  });

  it('rejects an unknown string', () => {
    // Given a string that is not a source
    const value: unknown = 'spotify';

    // When it is checked
    const result = isMusicSource(value);

    // Then it is rejected
    expect(result).toBe(false);
  });

  it('rejects a non-string value', () => {
    // Given a non-string value
    const value: unknown = 42;

    // When it is checked
    const result = isMusicSource(value);

    // Then it is rejected
    expect(result).toBe(false);
  });
});

describe('buildAvailableSources', () => {
  it('lists available sources in canonical order', () => {
    // Given every source flagged available out of order
    const flags = { subsonic: true, local: true, jellyfin: true };

    // When the list is built
    const available = buildAvailableSources(flags);

    // Then order is local, jellyfin, subsonic
    expect(available).toEqual(['local', 'jellyfin', 'subsonic']);
  });

  it('omits sources that are not available', () => {
    // Given only jellyfin available
    const flags = { local: false, jellyfin: true, subsonic: false };

    // When the list is built
    const available = buildAvailableSources(flags);

    // Then only jellyfin is present
    expect(available).toEqual(['jellyfin']);
  });

  it('returns an empty list when nothing is available', () => {
    // Given no source available
    const flags = { local: false, jellyfin: false, subsonic: false };

    // When the list is built
    const available = buildAvailableSources(flags);

    // Then the list is empty
    expect(available).toEqual([]);
  });
});

describe('resolveActiveSource', () => {
  it('keeps the persisted source when it is still available', () => {
    // Given a persisted source present in the available list
    const available = ['local', 'jellyfin'] as const;

    // When the active source is resolved
    const active = resolveActiveSource(available, 'jellyfin');

    // Then that source stays active
    expect(active).toBe('jellyfin');
  });

  it('falls back to the first available when the persisted source is gone', () => {
    // Given a persisted source no longer available
    const available = ['local', 'subsonic'] as const;

    // When the active source is resolved
    const active = resolveActiveSource(available, 'jellyfin');

    // Then the first available source is chosen
    expect(active).toBe('local');
  });

  it('falls back to the first available when nothing is persisted', () => {
    // Given no persisted choice
    const available = ['subsonic'] as const;

    // When the active source is resolved
    const active = resolveActiveSource(available, null);

    // Then the first available source is chosen
    expect(active).toBe('subsonic');
  });

  it('returns null when no source is available', () => {
    // Given an empty available list
    const available: readonly MusicSource[] = [];

    // When the active source is resolved
    const active = resolveActiveSource(available, 'local');

    // Then there is no active source
    expect(active).toBeNull();
  });
});
