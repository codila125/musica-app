/** Tracks this short or shorter never count as a play. */
const MIN_COUNTED_DURATION_SECONDS = 30;
/** A play counts after half the track, or this much listening on a long track. */
const MAX_LISTEN_TO_COUNT_SECONDS = 240;
/** Larger forward jumps between samples are seeks, not listening. */
const MAX_PLAYBACK_STEP_SECONDS = 5;

/** How much of the current track has really been heard, so seeks and skips don't count. */
export type ListenProgress = {
  readonly trackId: string | null;
  readonly positionSeconds: number;
  readonly listenedSeconds: number;
  readonly isCounted: boolean;
};

export type PlaybackSample = {
  readonly trackId: string;
  readonly positionSeconds: number;
  readonly durationSeconds: number;
};

export type ListenUpdate = {
  readonly progress: ListenProgress;
  /** True only on the sample that first makes this listen count as a play. */
  readonly isNewlyCounted: boolean;
};

export const EMPTY_LISTEN: ListenProgress = {
  trackId: null,
  positionSeconds: 0,
  listenedSeconds: 0,
  isCounted: false,
};

function startListen(sample: PlaybackSample): ListenUpdate {
  return {
    progress: { ...EMPTY_LISTEN, trackId: sample.trackId, positionSeconds: sample.positionSeconds },
    isNewlyCounted: false,
  };
}

function isListenEnough(listenedSeconds: number, durationSeconds: number): boolean {
  if (durationSeconds <= MIN_COUNTED_DURATION_SECONDS) return false;
  return listenedSeconds >= Math.min(durationSeconds / 2, MAX_LISTEN_TO_COUNT_SECONDS);
}

export function recordListen(progress: ListenProgress, sample: PlaybackSample): ListenUpdate {
  if (sample.trackId !== progress.trackId) return startListen(sample);

  const step = sample.positionSeconds - progress.positionSeconds;
  // A counted track going back to its start (repeat or replay) is heard again; a short rewind is not.
  const isAtStart = sample.positionSeconds <= MAX_PLAYBACK_STEP_SECONDS;
  if (step < 0 && progress.isCounted && isAtStart) return startListen(sample);

  const isPlaybackStep = step > 0 && step <= MAX_PLAYBACK_STEP_SECONDS;
  const listenedSeconds = progress.listenedSeconds + (isPlaybackStep ? step : 0);
  const isNewlyCounted =
    !progress.isCounted && isListenEnough(listenedSeconds, sample.durationSeconds);
  return {
    progress: {
      trackId: progress.trackId,
      positionSeconds: sample.positionSeconds,
      listenedSeconds,
      isCounted: progress.isCounted || isNewlyCounted,
    },
    isNewlyCounted,
  };
}
