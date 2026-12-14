import { fireEvent } from '@testing-library/react';

type TouchDrag = {
  readonly start: () => void;
  readonly moveTo: (pageY: number) => void;
  readonly end: () => void;
};

/** Drives a single-finger touch gesture that begins on `handle`. */
export function dragTouch(handle: HTMLElement): TouchDrag {
  const touch = { identifier: 1, pageX: 0, pageY: 0, target: handle };
  return {
    start: () => fireEvent.touchStart(handle, { touches: [touch], changedTouches: [touch] }),
    moveTo: (pageY) =>
      fireEvent.touchMove(handle, {
        touches: [{ ...touch, pageY }],
        changedTouches: [{ ...touch, pageY }],
      }),
    end: () => fireEvent.touchEnd(handle, { touches: [], changedTouches: [touch] }),
  };
}
