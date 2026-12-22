import { describe, expect, it } from 'bun:test';
import { renderHook } from '@testing-library/react';
import type { AccessibilityActionEvent } from 'react-native';

import { Playback } from './player-dock.test-support';
import { useSeek } from './use-seek';

function makeAction(actionName: string): AccessibilityActionEvent {
  return { nativeEvent: { actionName } } as AccessibilityActionEvent;
}

describe('useSeek', () => {
  it('steps ten seconds each way for screen readers', () => {
    // Given a song a minute in
    const sought: number[] = [];
    const { result } = renderHook(
      () =>
        useSeek({
          trackId: 'song',
          shareAt: () => 0,
          onSeek: (seconds) => {
            sought.push(seconds);
          },
        }),
      {
        wrapper: ({ children }) => (
          <Playback progress={{ currentTime: 60, duration: 185 }}>{children}</Playback>
        ),
      },
    );

    // When it is adjusted both ways
    result.current.targetProps.onAccessibilityAction(makeAction('increment'));
    result.current.targetProps.onAccessibilityAction(makeAction('decrement'));

    // Then it moves ten seconds, and says where it is
    expect(sought).toEqual([70, 50]);
    expect(result.current.targetProps.accessibilityValue.text).toBe('1:00 of 3:05');
  });
});
