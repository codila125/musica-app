type LaunchIntroStatus = 'pending' | 'played';

/** Lives as long as the app's process, so the animation plays once per cold start. */
let status: LaunchIntroStatus = 'pending';

export function getLaunchIntroStatus(): LaunchIntroStatus {
  return status;
}

export function setLaunchIntroStatus(next: LaunchIntroStatus): void {
  status = next;
}
