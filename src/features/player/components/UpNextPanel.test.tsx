import { describe, expect, it, spyOn } from 'bun:test';
import { fireEvent, render, screen } from '@testing-library/react';
import { View } from 'react-native';

import * as trackArtwork from '@/shared/components/TrackArtwork';
import type { Track } from '@/shared/types/track';

import { UpNextPanel } from './UpNextPanel';

const CURRENT_TRACK: Track = {
  id: 'track-1',
  uri: 'file:///music/track-1.mp3',
  title: 'Track One',
  durationMs: 1000,
};

const NEXT_TRACK: Track = {
  id: 'track-2',
  uri: 'file:///music/track-2.mp3',
  title: 'Track Two',
  durationMs: 1000,
};

const THIRD_TRACK: Track = {
  id: 'track-3',
  uri: 'file:///music/track-3.mp3',
  title: 'Track Three',
  durationMs: 1000,
};

const FOURTH_TRACK: Track = {
  id: 'track-4',
  uri: 'file:///music/track-4.mp3',
  title: 'Track Four',
  durationMs: 1000,
};

const UPCOMING_TRACKS = [NEXT_TRACK, THIRD_TRACK, FOURTH_TRACK];

describe('UpNextPanel', () => {
  it('mounts only a bounded part of a large queue', () => {
    // Given a queue with one hundred upcoming tracks
    const tracks = Array.from({ length: 100 }, (_, index) => ({
      ...NEXT_TRACK,
      id: `queued-${index}`,
      title: `Queued ${index}`,
    }));

    // When the Up Next panel opens
    render(
      <UpNextPanel currentTrack={CURRENT_TRACK} upcomingTracks={tracks} onSelectTrack={() => {}} />,
    );

    // Then distant queue rows remain unmounted
    expect(screen.getByTestId('queue-track-row-queued-0')).toBeTruthy();
    expect(screen.queryByTestId('queue-track-row-queued-8')).toBeNull();
    expect(screen.queryByTestId('queue-track-row-queued-99')).toBeNull();
  });

  it('selects an upcoming track', () => {
    // Given an upcoming track in the player queue
    let selectedTrackId = '';
    render(
      <UpNextPanel
        currentTrack={CURRENT_TRACK}
        upcomingTracks={[NEXT_TRACK]}
        onSelectTrack={(track) => {
          selectedTrackId = track.id;
        }}
      />,
    );

    // When the upcoming track is selected
    fireEvent.click(screen.getByLabelText('Play Track Two'));

    // Then it is sent to the player
    expect(selectedTrackId).toBe(NEXT_TRACK.id);
  });

  it('removes an upcoming track when its remove action is pressed', () => {
    // Given an upcoming track in the player queue
    let removedTrackId = '';
    render(
      <UpNextPanel
        currentTrack={CURRENT_TRACK}
        upcomingTracks={[NEXT_TRACK]}
        onSelectTrack={() => {}}
        onRemoveTrack={(track) => {
          removedTrackId = track.id;
        }}
      />,
    );

    // When its remove action is pressed
    fireEvent.click(screen.getByLabelText('Remove Track Two from Up Next'));

    // Then that track is sent to the queue removal handler
    expect(removedTrackId).toBe(NEXT_TRACK.id);
    expect(screen.queryByLabelText('Remove Track One from Up Next')).toBeNull();
  });

  it('reorders a track when it is dragged by the left handle', () => {
    // Given two upcoming tracks with a reorder handler
    let reorderedTrackId = '';
    let targetIndex = -1;
    render(
      <UpNextPanel
        currentTrack={CURRENT_TRACK}
        upcomingTracks={[NEXT_TRACK, THIRD_TRACK]}
        onSelectTrack={() => {}}
        onRemoveTrack={() => {}}
        onReorderTrack={(track, index) => {
          reorderedTrackId = track.id;
          targetIndex = index;
        }}
      />,
    );
    const dragHandle = screen.getByLabelText('Reorder Track Two');
    const row = screen.getByTestId('queue-track-row-track-2');

    // When track two is dragged down one row
    const touch = { identifier: 1, pageX: 0, pageY: 0, target: dragHandle };
    fireEvent.touchStart(dragHandle, { touches: [touch], changedTouches: [touch] });
    fireEvent.touchMove(dragHandle, {
      touches: [{ ...touch, pageY: 64 }],
      changedTouches: [{ ...touch, pageY: 64 }],
    });
    fireEvent.touchEnd(dragHandle, { touches: [], changedTouches: [touch] });

    // Then it is sent to the queue at its new position, between the handle and remove action
    expect(reorderedTrackId).toBe(NEXT_TRACK.id);
    expect(targetIndex).toBe(1);
    expect(
      screen
        .getAllByTestId(/^queue-track-row-/)
        .map((trackRow) => trackRow.getAttribute('data-testid')),
    ).toEqual(['queue-track-row-track-1', 'queue-track-row-track-3', 'queue-track-row-track-2']);
    expect(Array.from(row.children).indexOf(dragHandle)).toBe(0);
    expect(
      Array.from(row.children).indexOf(screen.getByLabelText('Remove Track Two from Up Next')),
    ).toBe(2);
  });

  it('keeps rows that are not dragged from rendering again during a drag', () => {
    // Given three upcoming tracks with stable queue handlers
    const artworkSpy = spyOn(trackArtwork, 'TrackArtwork');
    const handleSelectTrack = (): void => {};
    const handleRemoveTrack = (): void => {};
    const handleReorderTrack = (): void => {};
    render(
      <UpNextPanel
        currentTrack={CURRENT_TRACK}
        upcomingTracks={UPCOMING_TRACKS}
        onSelectTrack={handleSelectTrack}
        onRemoveTrack={handleRemoveTrack}
        onReorderTrack={handleReorderTrack}
      />,
    );
    const dragHandle = screen.getByLabelText('Reorder Track Two');
    const touch = { identifier: 1, pageX: 0, pageY: 0, target: dragHandle };
    fireEvent.touchStart(dragHandle, { touches: [touch], changedTouches: [touch] });
    const rendersBeforeMove = artworkSpy.mock.calls.length;

    // When the dragged row moves within its own slot
    fireEvent.touchMove(dragHandle, {
      touches: [{ ...touch, pageY: 10 }],
      changedTouches: [{ ...touch, pageY: 10 }],
    });

    // Then only the dragged row renders again
    try {
      expect(artworkSpy.mock.calls.length - rendersBeforeMove).toBe(1);
    } finally {
      fireEvent.touchEnd(dragHandle, { touches: [], changedTouches: [touch] });
      artworkSpy.mockRestore();
    }
  });

  it('visibly moves the dragged row with the touch', () => {
    // Given an upcoming track with its reorder handle
    render(
      <UpNextPanel
        currentTrack={CURRENT_TRACK}
        upcomingTracks={[NEXT_TRACK, THIRD_TRACK]}
        onSelectTrack={() => {}}
        onReorderTrack={() => {}}
      />,
    );
    const dragHandle = screen.getByLabelText('Reorder Track Two');
    const row = screen.getByTestId('queue-track-row-track-2');
    const touch = { identifier: 1, pageX: 0, pageY: 0, target: dragHandle };

    // When it is dragged partway toward the next row
    fireEvent.touchStart(dragHandle, { touches: [touch], changedTouches: [touch] });
    fireEvent.touchMove(dragHandle, {
      touches: [{ ...touch, pageY: 24 }],
      changedTouches: [{ ...touch, pageY: 24 }],
    });

    // Then the row has a visible movement transform before changing queue positions
    const draggedTransform = getComputedStyle(row).transform;
    fireEvent.touchEnd(dragHandle, { touches: [], changedTouches: [touch] });
    expect(draggedTransform).toBe('translateY(24px)');
  });

  it('advances the dragged row as the list autoscrolls', () => {
    // Given three upcoming tracks and a queue that can reorder them
    let targetIndex = -1;
    const onReorderTrack = (_track: Track, index: number): void => {
      targetIndex = index;
    };
    const { rerender } = render(
      <UpNextPanel
        currentTrack={CURRENT_TRACK}
        upcomingTracks={UPCOMING_TRACKS}
        onSelectTrack={() => {}}
        onReorderTrack={onReorderTrack}
        autoScrollOffset={0}
      />,
    );
    const dragHandle = screen.getByLabelText('Reorder Track Two');
    const touch = { identifier: 1, pageX: 0, pageY: 0, target: dragHandle };

    // When the queue scrolls one row while the pointer stays at the same drag position
    fireEvent.touchStart(dragHandle, { touches: [touch], changedTouches: [touch] });
    fireEvent.touchMove(dragHandle, {
      touches: [{ ...touch, pageY: 64 }],
      changedTouches: [{ ...touch, pageY: 64 }],
    });
    rerender(
      <UpNextPanel
        currentTrack={CURRENT_TRACK}
        upcomingTracks={UPCOMING_TRACKS}
        onSelectTrack={() => {}}
        onReorderTrack={onReorderTrack}
        autoScrollOffset={64}
      />,
    );
    fireEvent.touchEnd(dragHandle, { touches: [], changedTouches: [touch] });

    // Then the drop target accounts for the autoscrolled row
    expect(targetIndex).toBe(2);
  });

  it('keeps the drag handle active when its parent requests the touch responder', () => {
    // Given an upcoming track inside a parent that wants to handle vertical movement
    let reorderedTrackId = '';
    let parentReceivedResponder = false;
    render(
      <View
        onMoveShouldSetResponder={() => true}
        onResponderGrant={() => {
          parentReceivedResponder = true;
        }}
      >
        <UpNextPanel
          currentTrack={CURRENT_TRACK}
          upcomingTracks={[NEXT_TRACK, THIRD_TRACK]}
          onSelectTrack={() => {}}
          onReorderTrack={(track) => {
            reorderedTrackId = track.id;
          }}
        />
      </View>,
    );
    const dragHandle = screen.getByLabelText('Reorder Track Two');
    const touch = { identifier: 1, pageX: 0, pageY: 0, target: dragHandle };

    // When the parent requests the responder during a downward drag
    fireEvent.touchStart(dragHandle, { touches: [touch], changedTouches: [touch] });
    fireEvent.touchMove(dragHandle, {
      touches: [{ ...touch, pageY: 64 }],
      changedTouches: [{ ...touch, pageY: 64 }],
    });
    fireEvent.touchEnd(dragHandle, { touches: [], changedTouches: [touch] });

    // Then the queue keeps the gesture and the parent does not take over
    expect(reorderedTrackId).toBe(NEXT_TRACK.id);
    expect(parentReceivedResponder).toBe(false);
  });
});
