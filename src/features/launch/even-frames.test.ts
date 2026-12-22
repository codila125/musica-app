import { afterEach, beforeEach, describe, expect, it, type Mock, mock, spyOn } from 'bun:test';

import { whenFramesAreEven } from './even-frames';

let nextFrame: FrameRequestCallback = () => {};
let now = 0;
let requestSpy: Mock<typeof requestAnimationFrame>;
let clockSpy: Mock<typeof performance.now>;

beforeEach(() => {
  now = 0;
  requestSpy = spyOn(globalThis, 'requestAnimationFrame').mockImplementation((callback) => {
    nextFrame = callback;
    return 7;
  });
  clockSpy = spyOn(performance, 'now').mockImplementation(() => now);
});

afterEach(() => {
  requestSpy.mockRestore();
  clockSpy.mockRestore();
});

function drawFrames(count: number, gapMs: number): void {
  Array.from({ length: count }).forEach(() => {
    now += gapMs;
    nextFrame(now);
  });
}

describe('whenFramesAreEven', () => {
  it('answers after a run of quick frames', () => {
    // Given someone waiting for a quiet moment
    const listener = mock(() => {});
    whenFramesAreEven(listener);

    // When the frames come quickly for a while
    drawFrames(5, 17);
    const callsEarly = listener.mock.calls.length;
    drawFrames(7, 17);

    // Then they hear it once the run is long enough
    expect(callsEarly).toBe(0);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('starts counting again after a slow frame', () => {
    // Given a run that is almost long enough
    const listener = mock(() => {});
    whenFramesAreEven(listener);
    drawFrames(11, 17);

    // When a slow frame comes, and a few quick ones
    drawFrames(1, 120);
    drawFrames(11, 17);

    // Then the wait goes on
    expect(listener).not.toHaveBeenCalled();
  });

  it('can be called off', () => {
    // Given someone waiting
    const cancelSpy = spyOn(globalThis, 'cancelAnimationFrame').mockImplementation(() => {});
    const stop = whenFramesAreEven(() => {});

    // When they stop waiting
    stop();

    // Then no more frames are asked for
    expect(cancelSpy).toHaveBeenCalledWith(7);
    cancelSpy.mockRestore();
  });
});
