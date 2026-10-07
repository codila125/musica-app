import { afterEach, describe, expect, it } from 'bun:test';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import type { Track } from '@/shared/types/track';

import { PlayerBar } from './PlayerBar';

const TRACK: Track = {
  id: 'track-1',
  uri: 'file:///music/track-1.mp3',
  title: 'Track One',
  durationMs: 1000,
};

const NEXT_TRACK: Track = {
  id: 'track-2',
  uri: 'file:///music/track-2.mp3',
  title: 'Track Two',
  durationMs: 1000,
};

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

describe('PlayerBar lyrics', () => {
  it('opens and closes the lyrics panel from the top arrow', () => {
    // Given a player bar with lyrics for the current track
    const track = { ...TRACK, lyrics: 'First line\nSecond line' };

    // When the lyrics arrow is pressed twice
    render(
      <PlayerBar
        track={track}
        isPlaying={false}
        currentTime={0}
        duration={1}
        hasNext={false}
        hasPrevious={false}
        onSeek={() => {}}
        onPressPlayPause={() => {}}
        onPressNext={() => {}}
        onPressPrevious={() => {}}
      />,
    );
    fireEvent.click(screen.getByLabelText('Show lyrics'));

    // Then the lyrics are visible above the player controls
    expect(screen.getByTestId('scroll-panel')).toBeTruthy();
    expect(screen.getByTestId('scroll-panel-scroll').textContent).toContain('First line');
    expect(screen.getByTestId('scroll-panel-scroll').textContent).toContain('Second line');
    expect(screen.getByLabelText('Hide lyrics')).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Hide lyrics'));
    expect(screen.queryByTestId('scroll-panel')).toBeNull();
    expect(screen.getByLabelText('Play')).toBeTruthy();
  });

  it('resets an open lyrics panel when the current track changes', () => {
    // Given a player bar showing the first track's lyrics
    const firstTrack = { ...TRACK, lyrics: 'First track lyric' };
    const secondTrack = { ...NEXT_TRACK, lyrics: 'Second track lyric' };
    const view = render(
      <PlayerBar
        track={firstTrack}
        isPlaying={false}
        currentTime={0}
        duration={1}
        hasNext
        hasPrevious={false}
        onSeek={() => {}}
        onPressPlayPause={() => {}}
        onPressNext={() => {}}
        onPressPrevious={() => {}}
      />,
    );
    fireEvent.click(screen.getByLabelText('Show lyrics'));

    // When playback switches to the second track
    view.rerender(
      <PlayerBar
        track={secondTrack}
        isPlaying={false}
        currentTime={0}
        duration={1}
        hasNext={false}
        hasPrevious
        onSeek={() => {}}
        onPressPlayPause={() => {}}
        onPressNext={() => {}}
        onPressPrevious={() => {}}
      />,
    );

    // Then the old panel closes and the new track's lyrics open on demand
    expect(screen.queryByTestId('scroll-panel')).toBeNull();
    fireEvent.click(screen.getByLabelText('Show lyrics'));
    expect(screen.getByText('Second track lyric')).toBeTruthy();
  });

  it('shows the missing lyrics message when the track has no lyrics', async () => {
    // Given a player bar for a track without lyrics
    globalThis.fetch = Object.assign(
      async () =>
        new Response(JSON.stringify([]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      { preconnect: originalFetch.preconnect },
    );

    // When the lyrics arrow is pressed
    render(
      <PlayerBar
        track={TRACK}
        isPlaying={false}
        currentTime={0}
        duration={1}
        hasNext={false}
        hasPrevious={false}
        onSeek={() => {}}
        onPressPlayPause={() => {}}
        onPressNext={() => {}}
        onPressPrevious={() => {}}
      />,
    );
    fireEvent.click(screen.getByLabelText('Show lyrics'));

    // Then the player explains that no lyrics were found
    await waitFor(() => expect(screen.getByText('No lyrics found')).toBeTruthy());
  });

  it('retries missing lyrics when the panel is reopened', async () => {
    // Given an open panel whose first lookup found no lyrics
    globalThis.fetch = Object.assign(async () => new Response('', { status: 404 }), {
      preconnect: originalFetch.preconnect,
    });
    const track = { ...TRACK, lyricsUri: 'https://example.com/retry-lyrics' };
    render(
      <PlayerBar
        track={track}
        isPlaying={false}
        hasNext={false}
        hasPrevious={false}
        onSeek={() => {}}
        onPressPlayPause={() => {}}
        onPressNext={() => {}}
        onPressPrevious={() => {}}
      />,
    );
    fireEvent.click(screen.getByLabelText('Show lyrics'));
    await waitFor(() => expect(screen.getByText('No lyrics found')).toBeTruthy());

    // When lyrics become available and the user reopens the panel
    globalThis.fetch = Object.assign(async () => new Response('Newly available lyric'), {
      preconnect: originalFetch.preconnect,
    });
    fireEvent.click(screen.getByLabelText('Hide lyrics'));
    fireEvent.click(screen.getByLabelText('Show lyrics'));

    // Then the player retries and displays the newly available lyrics
    await waitFor(() => expect(screen.getByText('Newly available lyric')).toBeTruthy());
  });

  it('loads lyrics from the track endpoint when the panel opens', async () => {
    // Given a track with a remote lyrics endpoint
    globalThis.fetch = Object.assign(
      async () =>
        new Response(JSON.stringify({ Lyrics: [{ Text: 'Loaded line' }] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      { preconnect: originalFetch.preconnect },
    );
    const track = { ...TRACK, lyricsUri: 'https://example.com/lyrics' };

    // When the lyrics arrow is pressed
    render(
      <PlayerBar
        track={track}
        isPlaying={false}
        currentTime={0}
        duration={1}
        hasNext={false}
        hasPrevious={false}
        onSeek={() => {}}
        onPressPlayPause={() => {}}
        onPressNext={() => {}}
        onPressPrevious={() => {}}
      />,
    );
    fireEvent.click(screen.getByLabelText('Show lyrics'));

    // Then the loaded lyrics replace the loading state
    await waitFor(() => expect(screen.getByText('Loaded line')).toBeTruthy());
  });

  it('uses LRCLIB when the track has no source lyrics endpoint', async () => {
    // Given a track with artist metadata but no server lyrics endpoint
    globalThis.fetch = Object.assign(
      async () =>
        new Response(
          JSON.stringify([
            {
              trackName: TRACK.title,
              artistName: 'Artist One',
              duration: 181,
              plainLyrics: 'Backup line',
            },
          ]),
          {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          },
        ),
      { preconnect: originalFetch.preconnect },
    );
    const track = { ...TRACK, artist: 'Artist One', durationMs: 181_000 };

    // When the lyrics arrow is pressed
    render(
      <PlayerBar
        track={track}
        isPlaying={false}
        currentTime={0}
        duration={181}
        hasNext={false}
        hasPrevious={false}
        onSeek={() => {}}
        onPressPlayPause={() => {}}
        onPressNext={() => {}}
        onPressPrevious={() => {}}
      />,
    );
    fireEvent.click(screen.getByLabelText('Show lyrics'));

    // Then the fallback lyrics are shown in the player
    await waitFor(() => expect(screen.getByText('Backup line')).toBeTruthy());
  });

  it('uses title-only LRCLIB search for a local track', async () => {
    // Given a local track without artist metadata
    globalThis.fetch = Object.assign(
      async () =>
        new Response(
          JSON.stringify([{ trackName: 'Paniyon Sa', duration: 236, plainLyrics: 'Loaded line' }]),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      { preconnect: originalFetch.preconnect },
    );
    const track = {
      ...TRACK,
      title: 'Paniyon Sa',
      uri: 'file:///music/Paniyon Sa.mp3',
      durationMs: 236_000,
    };

    // When the lyrics arrow is pressed
    render(
      <PlayerBar
        track={track}
        isPlaying={false}
        currentTime={0}
        duration={236}
        hasNext={false}
        hasPrevious={false}
        onSeek={() => {}}
        onPressPlayPause={() => {}}
        onPressNext={() => {}}
        onPressPrevious={() => {}}
      />,
    );
    fireEvent.click(screen.getByLabelText('Show lyrics'));

    // Then the title-only fallback lyrics are shown
    await waitFor(() => expect(screen.getByText('Loaded line')).toBeTruthy());
  });
});
