const MINUTE_MS = 60_000;
/** The timed-sleep lengths the menu offers. */
export const SLEEP_TIMER_MINUTES = [15, 30, 45, 60] as const;
export const END_OF_TRACK_CHOICE = 'end-of-track';
/** A timed sleep fades the volume out across this last stretch. */
const FADE_OUT_MS = 10_000;
/** Covers the native progress interval, so the pause lands before the next track starts. */
const END_OF_TRACK_MARGIN_SECONDS = 1;

export type SleepTimer =
  | { readonly kind: 'off' }
  | { readonly kind: 'timed'; readonly endsAtMs: number }
  | { readonly kind: 'end-of-track' };

export const SLEEP_TIMER_OFF: SleepTimer = { kind: 'off' };

export type SleepCheck = {
  readonly nowMs: number;
  readonly isPlaying: boolean;
  readonly positionSeconds: number;
  /** 0 while unknown. */
  readonly durationSeconds: number;
};

/** `cancel` turns a timer off that ended while paused, so a later resume is not cut short. */
export type SleepAction = 'continue' | 'pause' | 'cancel';

export function startTimedSleep(minutes: number, nowMs: number): SleepTimer {
  return { kind: 'timed', endsAtMs: nowMs + minutes * MINUTE_MS };
}

export function sleepTimerAction(timer: SleepTimer, check: SleepCheck): SleepAction {
  switch (timer.kind) {
    case 'off':
      return 'continue';
    case 'timed':
      if (check.nowMs < timer.endsAtMs) return 'continue';
      return check.isPlaying ? 'pause' : 'cancel';
    case 'end-of-track': {
      const remainingSeconds = check.durationSeconds - check.positionSeconds;
      const isAtEnd = check.durationSeconds > 0 && remainingSeconds <= END_OF_TRACK_MARGIN_SECONDS;
      return check.isPlaying && isAtEnd ? 'pause' : 'continue';
    }
  }
}

/** The share of the volume a timed sleep leaves, from 1 down to 0 as it ends. */
export function sleepFadeFactor(timer: SleepTimer, nowMs: number): number {
  if (timer.kind !== 'timed') return 1;
  return Math.min(1, Math.max(0, (timer.endsAtMs - nowMs) / FADE_OUT_MS));
}

/** A menu choice id: a `SLEEP_TIMER_MINUTES` value, `END_OF_TRACK_CHOICE`, or anything else for off. */
export function sleepTimerFromChoice(choice: string, nowMs: number): SleepTimer {
  if (choice === END_OF_TRACK_CHOICE) return { kind: 'end-of-track' };
  const minutes = SLEEP_TIMER_MINUTES.find((option) => String(option) === choice);
  return minutes === undefined ? SLEEP_TIMER_OFF : startTimedSleep(minutes, nowMs);
}

export type SleepTimerDescription = {
  /** Shown beside the button while a timed sleep counts down. */
  readonly countdown: string | null;
  readonly label: string;
};

export function describeSleepTimer(timer: SleepTimer, nowMs: number): SleepTimerDescription {
  switch (timer.kind) {
    case 'off':
      return { countdown: null, label: 'Sleep timer off' };
    case 'end-of-track':
      return { countdown: null, label: 'Sleep timer, at the end of this track' };
    case 'timed': {
      const minutesLeft = Math.ceil(Math.max(0, timer.endsAtMs - nowMs) / MINUTE_MS);
      const unit = minutesLeft === 1 ? 'minute' : 'minutes';
      return { countdown: `${minutesLeft}m`, label: `Sleep timer, ${minutesLeft} ${unit} left` };
    }
  }
}
