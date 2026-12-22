import { QUEUE_ROW_HEIGHT } from './queue-row-height';

type QueueDrag = {
  readonly originIndex: number;
  /** How far the finger and any scrolling have carried the row. */
  readonly distance: number;
  readonly count: number;
};

type QueueDragPlacement = {
  readonly index: number;
  /** What is left between the row's new place and the finger. */
  readonly offset: number;
};

export function placeDraggedRow({ originIndex, distance, count }: QueueDrag): QueueDragPlacement {
  const reached = originIndex + Math.round(distance / QUEUE_ROW_HEIGHT);
  const index = Math.max(0, Math.min(count - 1, reached));
  return { index, offset: distance - (index - originIndex) * QUEUE_ROW_HEIGHT };
}
