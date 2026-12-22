import { afterEach, beforeEach, describe, expect, it, type Mock, mock, spyOn } from 'bun:test';
import { act, renderHook } from '@testing-library/react';

import { useTabRequest } from './use-tab-request';

const frames = new Map<number, FrameRequestCallback>();
let requestSpy: Mock<typeof requestAnimationFrame>;
let cancelSpy: Mock<typeof cancelAnimationFrame>;

beforeEach(() => {
  frames.clear();
  let lastFrame = 0;
  requestSpy = spyOn(globalThis, 'requestAnimationFrame').mockImplementation((callback) => {
    lastFrame += 1;
    frames.set(lastFrame, callback);
    return lastFrame;
  });
  cancelSpy = spyOn(globalThis, 'cancelAnimationFrame').mockImplementation((frame) => {
    if (typeof frame === 'number') frames.delete(frame);
  });
});

afterEach(() => {
  requestSpy.mockRestore();
  cancelSpy.mockRestore();
});

function drawFrame(): void {
  act(() => {
    for (const callback of frames.values()) callback(0);
  });
}

describe('useTabRequest', () => {
  it('shows the pressed tab before its page is built', () => {
    // Given Home is open
    const open = mock(() => {});
    const { result } = renderHook(() => useTabRequest(0));

    // When another tab is asked for
    act(() => result.current.request(2, open));
    const callsAtOnce = open.mock.calls.length;
    drawFrame();

    // Then it shows at once, and its page follows a frame later
    expect(result.current.shownIndex).toBe(2);
    expect(callsAtOnce).toBe(0);
    expect(open).toHaveBeenCalledTimes(1);
  });

  it('opens only the last of several quick presses', () => {
    // Given a tab was just asked for
    const openFirst = mock(() => {});
    const openSecond = mock(() => {});
    const { result } = renderHook(() => useTabRequest(0));
    act(() => result.current.request(1, openFirst));

    // When another is pressed in the same moment
    act(() => result.current.request(3, openSecond));
    drawFrame();

    // Then the first is never built
    expect(openFirst).not.toHaveBeenCalled();
    expect(openSecond).toHaveBeenCalledTimes(1);
    expect(result.current.shownIndex).toBe(3);
  });

  it('forgets a press that was taken back', () => {
    // Given another tab was pressed, and then the open one again
    const { result, rerender } = renderHook(({ index }) => useTabRequest(index), {
      initialProps: { index: 0 },
    });
    act(() => result.current.request(2, () => {}));
    act(() => result.current.request(0, () => {}));

    // When something else opens another tab
    rerender({ index: 1 });

    // Then that one shows
    expect(result.current.shownIndex).toBe(1);
  });

  it('follows the app again once the page is open', () => {
    // Given a pressed tab whose page has opened
    const { result, rerender } = renderHook(({ index }) => useTabRequest(index), {
      initialProps: { index: 0 },
    });
    act(() => result.current.request(2, () => {}));
    rerender({ index: 2 });

    // When something else opens another tab
    rerender({ index: 0 });

    // Then that one shows
    expect(result.current.shownIndex).toBe(0);
  });
});
