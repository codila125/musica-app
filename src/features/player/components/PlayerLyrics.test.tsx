import { afterEach, describe, expect, it } from 'bun:test';
import { fireEvent, screen, waitFor } from '@testing-library/react';

import { NEXT_TRACK, openPlayer, renderPhonePlayer, TRACK } from './player-dock.test-support';

const originalFetch = globalThis.fetch;
let player: ReturnType<typeof renderPhonePlayer> | null = null;

/** Opens the lyrics of a song in the full player. */
function showLyrics(track: typeof TRACK): void {
  player = renderPhonePlayer({ track, hasNext: true });
  openPlayer();
  fireEvent.click(screen.getByLabelText('Show lyrics'));
}

function answerWith(body: string, init?: ResponseInit): void {
  globalThis.fetch = Object.assign(async () => new Response(body, init), {
    preconnect: originalFetch.preconnect,
  });
}

function answerWithJson(body: unknown): void {
  answerWith(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } });
}

afterEach(() => {
  globalThis.fetch = originalFetch;
  player?.restore();
  player = null;
});

describe('player lyrics', () => {
  it('opens and closes the lyrics', () => {
    // Given a song with lyrics
    showLyrics({ ...TRACK, lyrics: 'First line\nSecond line' });
    const shown = screen.getByTestId('lyrics-scroll').textContent;

    // When the lyrics are hidden again
    fireEvent.click(screen.getByLabelText('Hide lyrics'));

    // Then they were readable, and the player is still there
    expect(shown).toBe('First line\nSecond line');
    expect(screen.queryByTestId('lyrics-scroll')).toBeNull();
    expect(screen.getByLabelText('Play')).toBeTruthy();
  });

  it('closes the lyrics when the song changes', () => {
    // Given the first song's lyrics
    showLyrics({ ...TRACK, lyrics: 'First track lyric' });

    // When the second song plays
    player?.update({ track: { ...NEXT_TRACK, lyrics: 'Second track lyric' } });

    // Then its lyrics open only when asked for
    expect(screen.queryByTestId('lyrics-scroll')).toBeNull();
    fireEvent.click(screen.getByLabelText('Show lyrics'));
    expect(screen.getByText('Second track lyric')).toBeTruthy();
  });

  it('shows that lyrics are loading', () => {
    // Given a server that has not answered yet
    globalThis.fetch = Object.assign(() => new Promise<Response>(() => {}), {
      preconnect: originalFetch.preconnect,
    });

    // When the lyrics open
    showLyrics({ ...TRACK, lyricsUri: 'https://example.com/slow-lyrics' });

    // Then something is shown in their place
    expect(screen.getByLabelText('Loading lyrics')).toBeTruthy();
  });

  it('says when a song has no lyrics', async () => {
    // Given no lyrics anywhere
    answerWithJson([]);

    // When the lyrics open
    showLyrics(TRACK);

    // Then the player says so
    await waitFor(() => expect(screen.getByText('No lyrics for this song')).toBeTruthy());
  });

  it('looks again when missing lyrics are reopened', async () => {
    // Given a song whose first lookup found nothing
    answerWith('', { status: 404 });
    showLyrics({ ...TRACK, lyricsUri: 'https://example.com/retry-lyrics' });
    await waitFor(() => expect(screen.getByText('No lyrics for this song')).toBeTruthy());

    // When lyrics become available and the listener reopens them
    answerWith('Newly available lyric');
    fireEvent.click(screen.getByLabelText('Hide lyrics'));
    fireEvent.click(screen.getByLabelText('Show lyrics'));

    // Then the new lyrics are shown
    await waitFor(() => expect(screen.getByText('Newly available lyric')).toBeTruthy());
  });

  it('loads lyrics from the server when opened', async () => {
    // Given a song with a lyrics address
    answerWithJson({ Lyrics: [{ Text: 'Loaded line' }] });

    // When the lyrics open
    showLyrics({ ...TRACK, lyricsUri: 'https://example.com/lyrics' });

    // Then the loaded lyrics are shown
    await waitFor(() => expect(screen.getByText('Loaded line')).toBeTruthy());
  });

  it('uses LRCLIB when the server has no lyrics', async () => {
    // Given a song with an artist but no lyrics address
    answerWithJson([
      {
        trackName: TRACK.title,
        artistName: 'Artist One',
        duration: 181,
        plainLyrics: 'Backup line',
      },
    ]);

    // When the lyrics open
    showLyrics({ ...TRACK, artist: 'Artist One', durationMs: 181_000 });

    // Then the ones found online are shown
    await waitFor(() => expect(screen.getByText('Backup line')).toBeTruthy());
  });

  it('searches LRCLIB by title for a local song', async () => {
    // Given a local song without an artist
    answerWithJson([{ trackName: 'Paniyon Sa', duration: 236, plainLyrics: 'Loaded line' }]);

    // When the lyrics open
    showLyrics({
      ...TRACK,
      title: 'Paniyon Sa',
      uri: 'file:///music/Paniyon Sa.mp3',
      durationMs: 236_000,
    });

    // Then the ones found by title are shown
    await waitFor(() => expect(screen.getByText('Loaded line')).toBeTruthy());
  });
});
