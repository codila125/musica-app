import { describe, expect, it } from 'bun:test';
import { act } from '@testing-library/react';

import { renderPlayer, setupPlayerWindowHarness } from './player-window.test-support';

const harness = setupPlayerWindowHarness();

describe('the play button', () => {
  it('stops a song that is still loading', async () => {
    // Given a song that was started and still loads
    const { result, track } = await renderPlayer(['a', 'b']);
    act(() => result.current.toggleTrack(track('a')));
    harness.publishStatus({ playing: false, isBuffering: true });

    // When the button is pressed
    act(() => result.current.toggleCurrentTrack());

    // Then the song does not start
    expect(harness.callMethods().at(-1)).toBe('pause');
  });

  it('starts the only song again after it has ended', async () => {
    // Given an album of one song that has played to its end
    const { result, track } = await renderPlayer(['a']);
    act(() => result.current.toggleTrack(track('a')));
    harness.publishStatus({ playing: false, currentTime: 60, duration: 60 });

    // When the button is pressed
    act(() => result.current.toggleCurrentTrack());

    // Then it plays from the beginning
    expect(harness.fake.calls.at(-2)).toEqual({ method: 'seekTo', arguments: [0] });
    expect(harness.callMethods().at(-1)).toBe('play');
  });
});
