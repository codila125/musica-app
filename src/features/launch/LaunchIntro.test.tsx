import { afterEach, beforeEach, describe, expect, it, jest, mock, spyOn } from 'bun:test';
import { act, fireEvent, render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { Text } from 'react-native';
import * as Reanimated from 'react-native-reanimated';

import * as splashScreen from '@/lib/splash-screen';
import { firstPageShown } from '@/shared/first-page-shown';

import * as evenFrames from './even-frames';
import { LaunchIntro } from './LaunchIntro';
import { getLaunchIntroStatus, setLaunchIntroStatus } from './launch-intro.store';
import { useLaunchStage } from './use-launch-stage';

const hideSpy = spyOn(splashScreen, 'hideNativeSplash');

beforeEach(() => {
  jest.useFakeTimers();
  hideSpy.mockClear();
  setLaunchIntroStatus('pending');
});

afterEach(() => {
  jest.useRealTimers();
  setLaunchIntroStatus('pending');
});

function Launch(): ReactElement {
  const { stage, enter, finish } = useLaunchStage();
  return (
    <>
      {stage === 'entering' ? null : <Text>The app</Text>}
      <LaunchIntro stage={stage} onEntered={enter} onFinish={finish} />
    </>
  );
}

/** Animations end at once in tests; only the waits between them take time. */
function pass(milliseconds: number): void {
  act(() => jest.advanceTimersByTime(milliseconds));
}

describe('LaunchIntro', () => {
  it('loads the app only once the animation stands still', () => {
    // Given the animation has not begun
    render(<Launch />);
    const isAppThereEarly = screen.queryByText('The app') !== null;

    // When it has played its way in
    pass(1000);

    // Then the app loads behind the still picture
    expect(isAppThereEarly).toBe(false);
    expect(screen.getByText('The app')).toBeTruthy();
    expect(screen.getByTestId('launch-intro')).toBeTruthy();
  });

  it('makes way as soon as the first page is there', () => {
    // Given the app loads behind the animation, and draws evenly
    const evenSpy = spyOn(evenFrames, 'whenFramesAreEven').mockImplementation((onEven) => {
      onEven();
      return () => {};
    });
    let sendFirstPage = (): void => {};
    const listenSpy = spyOn(firstPageShown, 'listen').mockImplementation((listener) => {
      sendFirstPage = listener;
      return () => {};
    });
    render(<Launch />);
    pass(1000);

    // When the first page shows
    act(() => sendFirstPage());

    // Then the animation is over before the longest hold would have ended
    expect(screen.queryByTestId('launch-intro')).toBeNull();
    listenSpy.mockRestore();
    evenSpy.mockRestore();
  });

  it('covers the app while the native splash is still up', () => {
    // Given a cold start

    // When the shell first renders
    render(<Launch />);

    // Then the animation is ready and the splash waits for its picture
    expect(screen.getByTestId('launch-intro')).toBeTruthy();
    expect(hideSpy).not.toHaveBeenCalled();
  });

  it('is left out of what screen readers hear', () => {
    // Given a cold start

    // When the shell first renders
    render(<Launch />);

    // Then the app beneath is all they find
    expect(screen.getByTestId('launch-intro').getAttribute('aria-hidden')).toBe('true');
  });

  it('plays and goes away even when its picture never reports back', () => {
    // Given the picture stays silent
    render(<Launch />);

    // When the wait is over
    pass(1000);
    pass(1500);

    // Then the splash is hidden and the app is free
    expect(hideSpy).toHaveBeenCalledWith({ fadeMs: 0 });
    expect(screen.queryByTestId('launch-intro')).toBeNull();
  });

  it('goes away when tapped', () => {
    // Given the animation is showing
    render(<Launch />);

    // When it is tapped
    fireEvent.click(screen.getByTestId('launch-intro'));
    pass(300);

    // Then the app shows at once
    expect(screen.queryByTestId('launch-intro')).toBeNull();
    expect(hideSpy).toHaveBeenCalled();
  });

  it('does not play again when the shell comes back after an error', () => {
    // Given it has played in this run of the app
    const { unmount } = render(<Launch />);
    fireEvent.click(screen.getByTestId('launch-intro'));
    pass(300);
    unmount();

    // When the shell mounts again
    render(<Launch />);

    // Then the app shows straight away
    expect(getLaunchIntroStatus()).toBe('played');
    expect(screen.queryByTestId('launch-intro')).toBeNull();
  });

  it('is skipped when motion is reduced', () => {
    // Given the phone asks for less motion
    const reducedMotion = spyOn(Reanimated, 'useReducedMotion').mockImplementation(
      mock(() => true),
    );

    // When the shell first renders
    render(<Launch />);

    // Then only the splash fades away
    expect(screen.queryByTestId('launch-intro')).toBeNull();
    expect(hideSpy).toHaveBeenCalledWith({ fadeMs: 150 });
    reducedMotion.mockRestore();
  });
});
