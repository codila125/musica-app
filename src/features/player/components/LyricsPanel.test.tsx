import { describe, expect, it } from 'bun:test';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { Text } from 'react-native';

import { LyricsPanel, lyricsPanelAutoScrollSpeed, lyricsPanelHeight } from './LyricsPanel';

type NativeLayoutEvent = {
  readonly nativeEvent: {
    readonly layout: {
      readonly x: number;
      readonly y: number;
      readonly width: number;
      readonly height: number;
    };
  };
};

type NativeLayoutTarget = HTMLElement & {
  __reactLayoutHandler?: (event: NativeLayoutEvent) => void;
  measureInWindow?: (
    callback: (x: number, y: number, width: number, height: number) => void,
  ) => void;
};

describe('lyricsPanelHeight', () => {
  it('uses the measured height for short lyrics', () => {
    // Given lyrics that fit below the panel limit
    const measuredHeight = 144;

    // When the panel height is calculated
    const height = lyricsPanelHeight(measuredHeight);

    // Then the panel fits the lyrics without extra scrolling space
    expect(height).toBe(144);
  });

  it('caps long lyrics at the scrollable panel limit', () => {
    // Given lyrics taller than the player should grow
    const measuredHeight = 640;

    // When the panel height is calculated
    const height = lyricsPanelHeight(measuredHeight);

    // Then the lyrics remain inside the player and can scroll
    expect(height).toBe(400);
  });

  it('uses the minimum height for empty and invalid measurements', () => {
    // Given empty, negative, or non-finite content measurements

    // When the panel height is calculated
    const emptyHeight = lyricsPanelHeight(0);
    const negativeHeight = lyricsPanelHeight(-10);
    const invalidHeight = lyricsPanelHeight(Number.NaN);

    // Then each panel remains large enough to display its fallback text
    expect(emptyHeight).toBe(72);
    expect(negativeHeight).toBe(72);
    expect(invalidHeight).toBe(72);
  });
});

describe('lyricsPanelAutoScrollSpeed', () => {
  it('scrolls toward the bottom when the drag reaches the lower edge', () => {
    // Given a drag pointer near the bottom edge of the lyrics panel
    const pageY = 365;

    // When the edge scroll speed is calculated
    const speed = lyricsPanelAutoScrollSpeed(pageY, 100, 280);

    // Then it requests downward scrolling
    expect(speed).toBeGreaterThan(0);
  });

  it('scrolls toward the top when the drag reaches the upper edge', () => {
    // Given a drag pointer near the top edge of the lyrics panel
    const pageY = 115;

    // When the edge scroll speed is calculated
    const speed = lyricsPanelAutoScrollSpeed(pageY, 100, 280);

    // Then it requests upward scrolling
    expect(speed).toBeLessThan(0);
  });

  it('stays still when the drag pointer is away from the panel edges', () => {
    // Given a drag pointer in the middle of the lyrics panel
    const pageY = 240;

    // When the edge scroll speed is calculated
    const speed = lyricsPanelAutoScrollSpeed(pageY, 100, 280);

    // Then it requests no scrolling
    expect(speed).toBe(0);
  });

  it('stays still when the viewport height is invalid', () => {
    // Given a viewport with no usable height

    // When edge scrolling is calculated
    const speed = lyricsPanelAutoScrollSpeed(20, 0, 0);

    // Then no scrolling is requested
    expect(speed).toBe(0);
  });

  it('caps the scroll speed at either edge', () => {
    // Given a drag pointer beyond the upper or lower viewport edge

    // When the edge scroll speed is calculated
    const upperSpeed = lyricsPanelAutoScrollSpeed(-100, 0, 280);
    const lowerSpeed = lyricsPanelAutoScrollSpeed(400, 0, 280);

    // Then each direction uses the maximum speed
    expect(upperSpeed).toBe(-420);
    expect(lowerSpeed).toBe(420);
  });
});

describe('LyricsPanel', () => {
  it('shows the loading state instead of lyrics while a request is pending', () => {
    // Given lyrics are loading for a track

    // When the lyrics panel renders
    render(<LyricsPanel lyrics="Previously loaded" isLoading />);

    // Then the loading message is visible
    expect(screen.getByText('Loading lyrics…')).toBeTruthy();
    expect(screen.queryByText('Previously loaded')).toBeNull();
  });

  it('shows a fallback when lyrics are missing or blank', () => {
    // Given no usable lyric text is available

    // When the lyrics panel renders
    render(<LyricsPanel lyrics="   " />);

    // Then it tells the user that lyrics were not found
    expect(screen.getByText('No lyrics found')).toBeTruthy();
  });

  it('renders supplied panel content in place of lyric text', () => {
    // Given a panel with queue content

    // When the panel renders its supplied children
    render(
      <LyricsPanel lyrics="Ignored lyric text">
        <Text>Next in queue</Text>
      </LyricsPanel>,
    );

    // Then the queue content replaces the lyric text
    expect(screen.getByText('Next in queue')).toBeTruthy();
    expect(screen.queryByText('Ignored lyric text')).toBeNull();
  });

  it('autoscrolls the lyrics when a drag stays near the viewport edge', () => {
    // Given measured lyrics content larger than the panel and a drag at its lower edge
    const scheduledFrames: FrameRequestCallback[] = [];
    const originalRequestAnimationFrame = globalThis.requestAnimationFrame;
    const originalCancelAnimationFrame = globalThis.cancelAnimationFrame;
    globalThis.requestAnimationFrame = (callback): number => {
      scheduledFrames.push(callback);
      return scheduledFrames.length;
    };
    globalThis.cancelAnimationFrame = () => {};
    const offsetDeltas: number[] = [];

    try {
      const { rerender } = render(
        <LyricsPanel
          dragPositionY={360}
          onAutoScroll={(offsetDelta) => offsetDeltas.push(offsetDelta)}
        >
          <Text>Long lyrics</Text>
        </LyricsPanel>,
      );
      const panel = screen.getByTestId('lyrics-panel') as NativeLayoutTarget;
      const scrollView = screen.getByTestId('lyrics-scroll') as NativeLayoutTarget;
      const content = scrollView.firstElementChild as NativeLayoutTarget | null;
      if (!content) throw new Error('Lyrics scroll content is missing');
      panel.measureInWindow = (callback) => callback(0, 100, 320, 280);
      act(() => {
        panel.__reactLayoutHandler?.({
          nativeEvent: { layout: { x: 0, y: 100, width: 320, height: 280 } },
        });
        content.__reactLayoutHandler?.({
          nativeEvent: { layout: { x: 0, y: 0, width: 320, height: 500 } },
        });
      });
      fireEvent.scroll(scrollView, { nativeEvent: { contentOffset: { x: 0, y: 100 } } });

      // When successive animation frames run
      const firstFrame = scheduledFrames.shift();
      act(() => firstFrame?.(0));
      const secondFrame = scheduledFrames.shift();
      act(() => secondFrame?.(16));
      rerender(
        <LyricsPanel
          dragPositionY={null}
          onAutoScroll={(offsetDelta) => offsetDeltas.push(offsetDelta)}
        >
          <Text>Long lyrics</Text>
        </LyricsPanel>,
      );

      // Then the panel requests a positive scroll delta
      expect(offsetDeltas.length).toBe(1);
      expect(offsetDeltas[0]).toBeGreaterThan(0);
    } finally {
      globalThis.requestAnimationFrame = originalRequestAnimationFrame;
      globalThis.cancelAnimationFrame = originalCancelAnimationFrame;
    }
  });
});
