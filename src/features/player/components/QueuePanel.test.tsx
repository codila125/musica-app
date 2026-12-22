import { describe, expect, it, spyOn } from 'bun:test';
import { render, screen } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { View } from 'react-native';

import * as trackArtwork from '@/shared/components/TrackArtwork';
import type { Track } from '@/shared/types/track';

import { QueuePanel } from './QueuePanel';
import { dragTouch } from './touch-drag.test-support';

function makeQueued(number: number): Track {
  return {
    id: `track-${number}`,
    uri: `file:///music/track-${number}.mp3`,
    title: `Track ${number}`,
    durationMs: 1000,
  };
}

const TRACKS = [makeQueued(2), makeQueued(3), makeQueued(4)];

function makePanel(overrides: Partial<ComponentProps<typeof QueuePanel>> = {}) {
  return (
    <QueuePanel
      tracks={TRACKS}
      isBeside={false}
      onSelectTrack={() => {}}
      onReorderTrack={() => {}}
      {...overrides}
    />
  );
}

function shownOrder(): (string | null)[] {
  return screen
    .getAllByTestId(/^queue-track-row-/)
    .map((row) => row.getAttribute('data-testid')?.replace('queue-track-row-', '') ?? null);
}

describe('QueuePanel', () => {
  it('mounts only a bounded part of a large queue', () => {
    // Given one hundred songs coming up
    const tracks = Array.from({ length: 100 }, (_, index) => makeQueued(index));

    // When the queue opens
    render(makePanel({ tracks }));

    // Then distant rows are not mounted
    expect(screen.getByTestId('queue-track-row-track-0')).toBeTruthy();
    expect(screen.queryByTestId('queue-track-row-track-8')).toBeNull();
    expect(screen.queryByTestId('queue-track-row-track-99')).toBeNull();
  });

  it('says when nothing is up next', () => {
    // Given an empty queue

    // When it opens
    render(makePanel({ tracks: [] }));

    // Then it says how to fill it
    expect(screen.getByText('Nothing up next')).toBeTruthy();
    expect(screen.getByText(/Choose Play next/)).toBeTruthy();
  });

  it('reorders a song when it is dragged by its handle', () => {
    // Given three songs coming up
    const moves: [string, number][] = [];
    render(makePanel({ onReorderTrack: ({ id }, index) => moves.push([id, index]) }));
    const drag = dragTouch(screen.getByLabelText('Reorder Track 2'));

    // When the first is dragged down one row
    drag.start();
    drag.moveTo(64);
    drag.end();

    // Then it takes the second place
    expect(moves).toEqual([['track-2', 1]]);
    expect(shownOrder()).toEqual(['track-3', 'track-2', 'track-4']);
  });

  it('leaves the queue alone when a song is put back', () => {
    // Given three songs coming up
    let moves = 0;
    render(
      makePanel({
        onReorderTrack: () => {
          moves += 1;
        },
      }),
    );
    const drag = dragTouch(screen.getByLabelText('Reorder Track 2'));

    // When one is dragged away and back
    drag.start();
    drag.moveTo(64);
    drag.moveTo(3);
    drag.end();

    // Then nothing is reordered
    expect(moves).toBe(0);
  });

  it('keeps rows that are not dragged from rendering again', () => {
    // Given a lifted row
    const artworkSpy = spyOn(trackArtwork, 'TrackArtwork');
    render(makePanel());
    const drag = dragTouch(screen.getByLabelText('Reorder Track 2'));
    drag.start();
    const rendersBeforeMove = artworkSpy.mock.calls.length;

    // When it moves within its own place
    drag.moveTo(10);
    const renders = artworkSpy.mock.calls.length - rendersBeforeMove;
    drag.end();
    artworkSpy.mockRestore();

    // Then at most that row renders again
    expect(renders).toBeLessThanOrEqual(1);
  });

  it('moves the row with the finger, slightly tilted', () => {
    // Given a song's row
    render(makePanel());
    const row = screen.getByTestId('queue-track-row-track-2');
    const drag = dragTouch(screen.getByLabelText('Reorder Track 2'));

    // When it is dragged part of the way to the next
    drag.start();
    drag.moveTo(24);
    const transform = getComputedStyle(row).transform;
    drag.end();

    // Then it follows, and settles when let go
    expect(transform).toBe('translateY(24px) rotate(-1.2deg)');
    expect(getComputedStyle(row).transform).toBe('');
  });

  it('stops the list from scrolling while a row is held', () => {
    // Given the queue
    render(makePanel());
    const list = screen.getByTestId('queue-list');
    const drag = dragTouch(screen.getByLabelText('Reorder Track 2'));

    // When a row is held and let go
    drag.start();
    const whileHeld = getComputedStyle(list).touchAction;
    drag.end();

    // Then the list only stays still in between
    expect(whileHeld).toBe('none');
    expect(getComputedStyle(list).touchAction).not.toBe('none');
  });

  it('keeps the drag when its parent asks for the touch', () => {
    // Given a queue inside something that wants vertical movement
    let moves = 0;
    let hasParentTakenOver = false;
    render(
      <View
        onMoveShouldSetResponder={() => true}
        onResponderGrant={() => {
          hasParentTakenOver = true;
        }}
      >
        {makePanel({
          onReorderTrack: () => {
            moves += 1;
          },
        })}
      </View>,
    );
    const drag = dragTouch(screen.getByLabelText('Reorder Track 2'));

    // When the parent asks for it mid-drag
    drag.start();
    drag.moveTo(64);
    drag.end();

    // Then the queue keeps it
    expect(moves).toBe(1);
    expect(hasParentTakenOver).toBe(false);
  });
});
