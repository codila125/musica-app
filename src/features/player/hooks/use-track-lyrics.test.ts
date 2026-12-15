import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { act, renderHook, waitFor } from '@testing-library/react';
import { notifySourceAvailabilityChanged } from '@/shared/source-availability-events';
import type { Track } from '@/shared/types/track';
import { useTrackLyrics } from './use-track-lyrics';

const originalFetch = globalThis.fetch;
let requestCount = 0;

beforeEach(() => {
  notifySourceAvailabilityChanged();
  requestCount = 0;
});

afterEach(() => {
  globalThis.fetch = originalFetch;
});

function makeTrack(overrides: Partial<Track> = {}): Track {
  return {
    id: 'track-1',
    uri: 'https://example.com/track-1.mp3',
    title: 'Track One',
    durationMs: 0,
    lyricsUri: 'https://example.com/track-1/lyrics',
    ...overrides,
  };
}

function serveLyrics(lyrics: string | null): void {
  globalThis.fetch = Object.assign(
    async () => {
      requestCount += 1;
      return lyrics === null ? new Response('', { status: 404 }) : new Response(lyrics);
    },
    { preconnect: originalFetch.preconnect },
  );
}

function renderLyrics(track: Track, isEnabled: boolean) {
  return renderHook(
    (props: { track: Track; isEnabled: boolean }) => useTrackLyrics(props.track, props),
    {
      initialProps: { track, isEnabled },
    },
  );
}

describe('useTrackLyrics', () => {
  it('stays idle without a request while lyrics are hidden', () => {
    // Given a server with lyrics
    serveLyrics('Server line');

    // When the hook runs with lyrics hidden
    const { result } = renderLyrics(makeTrack(), false);

    // Then nothing is requested
    expect(result.current).toEqual({ status: 'idle' });
    expect(requestCount).toBe(0);
  });

  it('shows lyrics the track already carries without a request', () => {
    // Given a track with embedded lyrics
    serveLyrics('Server line');

    // When lyrics are shown
    const { result } = renderLyrics(makeTrack({ lyrics: 'Embedded line' }), true);

    // Then the embedded lyrics are ready at once
    expect(result.current).toEqual({ status: 'ready', lyrics: 'Embedded line' });
    expect(requestCount).toBe(0);
  });

  it('loads lyrics from the sources once shown', async () => {
    // Given a server with lyrics
    serveLyrics('Server line');

    // When lyrics are shown
    const { result } = renderLyrics(makeTrack(), true);

    // Then the hook reports loading and then the lyrics
    expect(result.current).toEqual({ status: 'loading' });
    await waitFor(() => expect(result.current).toEqual({ status: 'ready', lyrics: 'Server line' }));
  });

  it('retries missing lyrics when shown again', async () => {
    // Given lyrics that were not found on the first lookup
    serveLyrics(null);
    const track = makeTrack({ title: '' });
    const { result, rerender } = renderLyrics(track, true);
    await waitFor(() => expect(result.current).toEqual({ status: 'missing' }));

    // When lyrics are hidden and shown again
    rerender({ track, isEnabled: false });
    rerender({ track, isEnabled: true });

    // Then the hook looks the lyrics up again
    expect(result.current).toEqual({ status: 'loading' });
    await waitFor(() => expect(requestCount).toBe(2));
  });

  it('shows lyrics saved onto the current track', async () => {
    // Given lyrics that were not found for the playing track
    serveLyrics(null);
    const track = makeTrack({ title: '' });
    const { result, rerender } = renderLyrics(track, true);
    await waitFor(() => expect(result.current).toEqual({ status: 'missing' }));

    // When a download saves lyrics onto the same track
    rerender({ track: { ...track, lyrics: 'Saved line' }, isEnabled: true });

    // Then the saved lyrics are shown
    expect(result.current).toEqual({ status: 'ready', lyrics: 'Saved line' });
  });

  it('forgets the previous track lyrics when the track changes', async () => {
    // Given lyrics loaded for one track
    serveLyrics('First track line');
    const { result, rerender } = renderLyrics(makeTrack(), true);
    await waitFor(() =>
      expect(result.current).toEqual({ status: 'ready', lyrics: 'First track line' }),
    );

    // When the next track starts
    rerender({
      track: makeTrack({
        id: 'track-2',
        uri: 'https://example.com/track-2.mp3',
        lyricsUri: 'https://example.com/track-2/lyrics',
      }),
      isEnabled: true,
    });

    // Then the old lyrics are not shown while the new ones load
    expect(result.current).toEqual({ status: 'loading' });
    await act(async () => {});
  });
});
