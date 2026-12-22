import { fireEvent } from '@testing-library/react';

type TouchPoint = { readonly pageX?: number; readonly pageY?: number };

type TouchDrag = {
  readonly start: () => void;
  /** A bare number moves straight up or down. */
  readonly moveTo: (point: number | TouchPoint) => void;
  readonly end: () => void;
};

/** Drives a single-finger touch gesture that begins on `handle`. */
export function dragTouch(handle: HTMLElement, from: TouchPoint = {}): TouchDrag {
  const touchAt = ({ pageX = 0, pageY = 0 }: TouchPoint) => ({
    identifier: 1,
    pageX,
    pageY,
    clientX: pageX,
    clientY: pageY,
    target: handle,
  });
  const touch = touchAt(from);
  return {
    start: () => fireEvent.touchStart(handle, { touches: [touch], changedTouches: [touch] }),
    moveTo: (point) => {
      const moved = touchAt({ ...from, ...(typeof point === 'number' ? { pageY: point } : point) });
      fireEvent.touchMove(handle, { touches: [moved], changedTouches: [moved] });
    },
    end: () => fireEvent.touchEnd(handle, { touches: [], changedTouches: [touch] }),
  };
}
