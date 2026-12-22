import { afterEach, beforeEach, describe, expect, it, type Mock, spyOn } from 'bun:test';
import { act, renderHook } from '@testing-library/react';
import type { LayoutChangeEvent } from 'react-native';

import { makeQueue } from '@/features/player/test-helpers';

import { useQueueDrag } from './use-queue-drag';

const TRACKS = makeQueue(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']);
const VIEWPORT_HEIGHT = 248;

let frames: FrameRequestCallback[] = [];
let requestFrame: Mock<typeof requestAnimationFrame>;

beforeEach(() => {
  frames = [];
  requestFrame = spyOn(globalThis, 'requestAnimationFrame').mockImplementation((callback) =>
    frames.push(callback),
  );
});

afterEach(() => requestFrame.mockRestore());

/** Runs the scrolling frame by frame until `until` milliseconds. */
function runFrames(until: number): void {
  for (let time = 0; time <= until; time += 30) act(() => frames.shift()?.(time));
}

describe('useQueueDrag', () => {
  it('carries the row further as the list scrolls under a held finger', () => {
    // Given the first song held at the bottom edge of a list with more below
    const moves: [string, number][] = [];
    const { result } = renderHook(() =>
      useQueueDrag({ tracks: TRACKS, onReorder: ({ id }, index) => moves.push([id, index]) }),
    );
    act(() => {
      result.current.autoScroll.onViewportLayout({
        nativeEvent: { layout: { x: 0, y: 0, width: 400, height: VIEWPORT_HEIGHT } },
      } as LayoutChangeEvent);
      result.current.autoScroll.onContentSizeChange(400, TRACKS.length * 62);
      result.current.handlers?.onStart('a', 30);
      result.current.handlers?.onMove('a', { distance: 186, pageY: VIEWPORT_HEIGHT });
    });
    const indexBeforeScroll = result.current.displayTracks.findIndex(({ id }) => id === 'a');

    // When the list scrolls to its end under the finger
    runFrames(1500);
    act(() => result.current.handlers?.onEnd('a'));

    // Then the song lands further down than the finger alone took it
    expect(indexBeforeScroll).toBe(3);
    expect(moves).toEqual([['a', 7]]);
  });

  it('moves a song one place for screen readers', () => {
    // Given a queue
    const moves: [string, number][] = [];
    const { result } = renderHook(() =>
      useQueueDrag({ tracks: TRACKS, onReorder: ({ id }, index) => moves.push([id, index]) }),
    );

    // When the second song is moved up, and the first cannot be
    act(() => result.current.handlers?.onAccessibleMove('b', -1));
    act(() => result.current.handlers?.onAccessibleMove('b', -1));

    // Then only the possible move happens
    expect(moves).toEqual([['b', 0]]);
  });
});
