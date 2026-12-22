import { afterEach, beforeEach, describe, expect, it, jest, mock, spyOn } from 'bun:test';
import { act, fireEvent, render, screen } from '@testing-library/react';
import * as Reanimated from 'react-native-reanimated';

import * as splashScreen from '@/lib/splash-screen';

import { LaunchIntro } from './LaunchIntro';
import { getLaunchIntroStatus, setLaunchIntroStatus } from './launch-intro.store';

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

describe('LaunchIntro', () => {
  it('covers the app while the native splash is still up', () => {
    // Given a cold start

    // When the shell first renders
    render(<LaunchIntro />);

    // Then the animation is ready and the splash waits for its picture
    expect(screen.getByTestId('launch-intro')).toBeTruthy();
    expect(hideSpy).not.toHaveBeenCalled();
  });

  it('is left out of what screen readers hear', () => {
    // Given a cold start

    // When the shell first renders
    render(<LaunchIntro />);

    // Then the app beneath is all they find
    expect(screen.getByTestId('launch-intro').getAttribute('aria-hidden')).toBe('true');
  });

  it('plays and goes away even when its picture never reports back', () => {
    // Given the picture stays silent
    render(<LaunchIntro />);

    // When the wait is over
    act(() => jest.advanceTimersByTime(1000));

    // Then the splash is hidden and the app is free
    expect(hideSpy).toHaveBeenCalledWith({ fadeMs: 0 });
    expect(screen.queryByTestId('launch-intro')).toBeNull();
  });

  it('goes away when tapped', () => {
    // Given the animation is showing
    render(<LaunchIntro />);

    // When it is tapped
    fireEvent.click(screen.getByTestId('launch-intro'));

    // Then the app shows at once
    expect(screen.queryByTestId('launch-intro')).toBeNull();
    expect(hideSpy).toHaveBeenCalled();
  });

  it('does not play again when the shell comes back after an error', () => {
    // Given it has played in this run of the app
    const { unmount } = render(<LaunchIntro />);
    act(() => jest.advanceTimersByTime(1000));
    unmount();

    // When the shell mounts again
    render(<LaunchIntro />);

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
    render(<LaunchIntro />);

    // Then only the splash fades away
    expect(screen.queryByTestId('launch-intro')).toBeNull();
    expect(hideSpy).toHaveBeenCalledWith({ fadeMs: 150 });
    reducedMotion.mockRestore();
  });
});
