/** Two frames at 60 Hz, with some room for timing noise. */
const SLOWEST_EVEN_FRAME_MS = 36;
const EVEN_FRAME_COUNT = 12;

/** Calls back once the app draws without stalling. Returns a way to stop waiting. */
export function whenFramesAreEven(onEven: () => void): () => void {
  let lastFrameAt = performance.now();
  let evenCount = 0;
  const watch = (): void => {
    const now = performance.now();
    evenCount = now - lastFrameAt <= SLOWEST_EVEN_FRAME_MS ? evenCount + 1 : 0;
    lastFrameAt = now;
    if (evenCount >= EVEN_FRAME_COUNT) {
      onEven();
      return;
    }
    request = requestAnimationFrame(watch);
  };
  let request = requestAnimationFrame(watch);
  return () => cancelAnimationFrame(request);
}
