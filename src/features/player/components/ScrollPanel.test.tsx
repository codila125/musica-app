import { describe, expect, it, spyOn } from 'bun:test';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { Text } from 'react-native';

import { ScrollPanel, scrollPanelAutoScrollSpeed, scrollPanelHeight } from './ScrollPanel';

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

describe('scrollPanelHeight', () => {
  it('uses the measured height for short content', () => {
    // Given content that fits below the panel limit
    const measuredHeight = 144;

    // When the panel height is calculated
    const height = scrollPanelHeight(measuredHeight);

    // Then the panel fits the content without extra scrolling space
    expect(height).toBe(144);
  });

  it('caps long content at the scrollable panel limit', () => {
    // Given content taller than the player should grow
    const measuredHeight = 640;

    // When the panel height is calculated
    const height = scrollPanelHeight(measuredHeight);

    // Then the content remains inside the player and can scroll
    expect(height).toBe(400);
  });

  it('uses the minimum height for empty and invalid measurements', () => {
    // Given empty, negative, or non-finite content measurements

    // When the panel height is calculated
    const emptyHeight = scrollPanelHeight(0);
    const negativeHeight = scrollPanelHeight(-10);
    const invalidHeight = scrollPanelHeight(Number.NaN);

    // Then each panel remains large enough to display its fallback text
    expect(emptyHeight).toBe(72);
    expect(negativeHeight).toBe(72);
    expect(invalidHeight).toBe(72);
  });
});

describe('scrollPanelAutoScrollSpeed', () => {
  it('scrolls toward the bottom when the drag reaches the lower edge', () => {
    // Given a drag pointer near the bottom edge of the panel
    const pageY = 365;

    // When the edge scroll speed is calculated
    const speed = scrollPanelAutoScrollSpeed(pageY, 100, 280);

    // Then it requests downward scrolling
    expect(speed).toBeGreaterThan(0);
  });

  it('scrolls toward the top when the drag reaches the upper edge', () => {
    // Given a drag pointer near the top edge of the panel
    const pageY = 115;

    // When the edge scroll speed is calculated
    const speed = scrollPanelAutoScrollSpeed(pageY, 100, 280);

    // Then it requests upward scrolling
    expect(speed).toBeLessThan(0);
  });

  it('stays still when the drag pointer is away from the panel edges', () => {
    // Given a drag pointer in the middle of the panel
    const pageY = 240;

    // When the edge scroll speed is calculated
    const speed = scrollPanelAutoScrollSpeed(pageY, 100, 280);

    // Then it requests no scrolling
    expect(speed).toBe(0);
  });

  it('stays still when the viewport height is invalid', () => {
    // Given a viewport with no usable height

    // When edge scrolling is calculated
    const speed = scrollPanelAutoScrollSpeed(20, 0, 0);

    // Then no scrolling is requested
    expect(speed).toBe(0);
  });

  it('caps the scroll speed at either edge', () => {
    // Given a drag pointer beyond the upper or lower viewport edge

    // When the edge scroll speed is calculated
    const upperSpeed = scrollPanelAutoScrollSpeed(-100, 0, 280);
    const lowerSpeed = scrollPanelAutoScrollSpeed(400, 0, 280);

    // Then each direction uses the maximum speed
    expect(upperSpeed).toBe(-420);
    expect(lowerSpeed).toBe(420);
  });
});

describe('ScrollPanel', () => {
  it('renders its supplied content', () => {
    // Given a panel with queue content

    // When the panel renders its supplied children
    render(
      <ScrollPanel>
        <Text>Next in queue</Text>
      </ScrollPanel>,
    );

    // Then the content is visible
    expect(screen.getByText('Next in queue')).toBeTruthy();
  });

  it('autoscrolls the content when a drag stays near the viewport edge', () => {
    // Given measured content larger than the panel and a drag at its lower edge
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
        <ScrollPanel
          dragPositionY={360}
          onAutoScroll={(offsetDelta) => offsetDeltas.push(offsetDelta)}
        >
          <Text>Long content</Text>
        </ScrollPanel>,
      );
      const panel = screen.getByTestId('scroll-panel') as NativeLayoutTarget;
      const scrollView = screen.getByTestId('scroll-panel-scroll') as NativeLayoutTarget;
      const content = scrollView.firstElementChild as NativeLayoutTarget | null;
      if (!content) throw new Error('Panel scroll content is missing');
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
        <ScrollPanel
          dragPositionY={null}
          onAutoScroll={(offsetDelta) => offsetDeltas.push(offsetDelta)}
        >
          <Text>Long content</Text>
        </ScrollPanel>,
      );

      // Then the panel requests a positive scroll delta
      expect(offsetDeltas.length).toBe(1);
      expect(offsetDeltas[0]).toBeGreaterThan(0);
    } finally {
      globalThis.requestAnimationFrame = originalRequestAnimationFrame;
      globalThis.cancelAnimationFrame = originalCancelAnimationFrame;
    }
  });

  it('keeps the followed line in the middle of the panel', () => {
    // Given content taller than the panel's 400 point limit
    const { rerender } = render(<ScrollPanel followedOffset={null} />);
    const scrollView = screen.getByTestId('scroll-panel-scroll') as NativeLayoutTarget;
    const content = scrollView.firstElementChild as NativeLayoutTarget | null;
    act(() =>
      content?.__reactLayoutHandler?.({
        nativeEvent: { layout: { x: 0, y: 0, width: 320, height: 1000 } },
      }),
    );
    const scroll = spyOn(scrollView, 'scroll');

    // When the followed line sits 600 points down
    rerender(<ScrollPanel followedOffset={600} />);

    // Then half a panel stays visible above it
    expect(scroll).toHaveBeenLastCalledWith(expect.objectContaining({ top: 400 }));
  });
});
