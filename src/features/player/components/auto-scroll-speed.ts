const EDGE_SIZE = 56;
const MAX_SPEED = 420;

export type ScrollViewport = { readonly top: number; readonly height: number };

/** How fast a list scrolls, in points per second, while a drag is held near one of its edges. */
export function autoScrollSpeed(pageY: number, { top, height }: ScrollViewport): number {
  if (height <= 0) return 0;

  const edgeSize = Math.min(EDGE_SIZE, height / 2);
  const distanceFromTop = pageY - top;
  if (distanceFromTop < edgeSize) {
    return -MAX_SPEED * Math.min(1, (edgeSize - distanceFromTop) / edgeSize);
  }

  const distanceFromBottom = top + height - pageY;
  if (distanceFromBottom < edgeSize) {
    return MAX_SPEED * Math.min(1, (edgeSize - distanceFromBottom) / edgeSize);
  }
  return 0;
}
