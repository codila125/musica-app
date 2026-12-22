import { describe, expect, it } from 'bun:test';
import { act } from '@testing-library/react';
import { renderPlayer, setupPlayerWindowHarness } from './player-window.test-support';

const NETWORK_ERROR = 2001;
const DECODER_ERROR = 4003;
const harness = setupPlayerWindowHarness();

describe('player failures', () => {
  it('reports a song that stopped because the server is unreachable', async () => {
    // Given a song playing 42 seconds in
    const { result, track } = await renderPlayer(['a', 'b']);
    act(() => result.current.toggleTrack(track('a')));
    harness.publishStatus({ playing: true, currentTime: 42, duration: 200 });

    // When the connection drops
    act(() => harness.fake.failNatively(NETWORK_ERROR, { currentTime: 42, duration: 200 }));

    // Then the song stays current and paused where it stopped, with the reason
    expect(result.current.playbackFailure).toBe('unreachable');
    expect(result.current.currentTrack?.id).toBe('a');
    expect(result.current.isPlaying).toBe(false);
    expect(result.current.currentTime).toBe(42);
  });

  it('reports a song the phone cannot play', async () => {
    // Given a song that was just started
    const { result, track } = await renderPlayer(['a', 'b']);
    act(() => result.current.toggleTrack(track('a')));

    // When native cannot decode it
    act(() => harness.fake.failNatively(DECODER_ERROR));

    // Then the failure is not blamed on the connection
    expect(result.current.playbackFailure).toBe('unplayable');
  });

  it('plays the next song on a fresh native player after a failure', async () => {
    // Given a song that failed
    const { result, track } = await renderPlayer(['a', 'b']);
    act(() => result.current.toggleTrack(track('a')));
    const failedPlayer = harness.fake;
    act(() => failedPlayer.failNatively(DECODER_ERROR));

    // When the listener presses Next
    act(() => result.current.playNext());

    // Then the next song plays on a new player, because the failed one never plays again
    expect(harness.fake).not.toBe(failedPlayer);
    expect(harness.fake.playlist.playing).toBe(true);
    expect(harness.fake.sources).toContain('file:///b.mp3');
    expect(result.current.currentTrack?.id).toBe('b');
    expect(result.current.playbackFailure).toBeNull();
  });

  it('retries the failed song from where it stopped', async () => {
    // Given a song that failed 42 seconds in
    const { result, track } = await renderPlayer(['a', 'b']);
    act(() => result.current.toggleTrack(track('a')));
    act(() => harness.fake.failNatively(NETWORK_ERROR, { currentTime: 42 }));

    // When the listener presses play
    act(() => result.current.toggleCurrentTrack());

    // Then the same song is loaded again and continues from 42 seconds
    expect(harness.fake.sources[0]).toBe('file:///a.mp3');
    expect(harness.fake.calls).toContainEqual({ method: 'seekTo', arguments: [42] });
    expect(harness.fake.playlist.playing).toBe(true);
    expect(result.current.playbackFailure).toBeNull();
  });

  it('recovers from failures in a row', async () => {
    // Given a song that failed and failed again on retry
    const { result, track } = await renderPlayer(['a', 'b']);
    act(() => result.current.toggleTrack(track('a')));
    act(() => harness.fake.failNatively(NETWORK_ERROR));
    act(() => result.current.toggleCurrentTrack());
    act(() => harness.fake.failNatively(NETWORK_ERROR));

    // When the listener retries once more
    act(() => result.current.toggleCurrentTrack());

    // Then the song plays
    expect(harness.fake.playlist.playing).toBe(true);
    expect(result.current.playbackFailure).toBeNull();
  });

  it('leaves the fresh player empty when the queue changes before a retry', async () => {
    // Given a song that failed
    const { result, track } = await renderPlayer(['a', 'b', 'c']);
    act(() => result.current.toggleTrack(track('a')));
    act(() => harness.fake.failNatively(NETWORK_ERROR));

    // When an upcoming song is removed
    act(() => result.current.removeQueueTrack(track('b')));

    // Then nothing is loaded without the failed song in front of it
    expect(harness.fake.sources).toEqual([]);
  });

  it('reports buffering', async () => {
    // Given a song that was just started
    const { result, track } = await renderPlayer(['a', 'b']);
    act(() => result.current.toggleTrack(track('a')));

    // When native waits for data
    harness.publishStatus({ playing: true, isBuffering: true });

    // Then the player is buffering
    expect(result.current.isBuffering).toBe(true);
  });
});
