import {
  END_OF_TRACK_CHOICE,
  type SleepTimer,
  sleepTimerFromChoice,
} from '@/features/sleep-timer/sleep-timer.service';
import { setSleepTimer } from '@/features/sleep-timer/sleep-timer.store';

type StartedTimer = { readonly timer: SleepTimer; readonly choice: string };

/** A timed sleep only knows when it ends, so what was picked is kept beside it. */
let started: StartedTimer | null = null;

export function startSleepTimer(choice: string): void {
  const timer = sleepTimerFromChoice(choice, Date.now());
  started = { timer, choice };
  setSleepTimer(timer);
}

/** What the listener picked to start this timer, or null when it was not picked here. */
export function choiceBehind(timer: SleepTimer): string | null {
  if (timer.kind === 'end-of-track') return END_OF_TRACK_CHOICE;
  return started?.timer === timer && timer.kind !== 'off' ? started.choice : null;
}
