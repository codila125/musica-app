import { describe, expect, it, spyOn } from 'bun:test';
import { renderHook } from '@testing-library/react';
import { makeQueue } from '@/features/player/test-helpers';
import type { Track } from '@/shared/types/track';
import * as shuffleModule from '@/shared/utils/shuffle';
import { useQueueContinuation } from './use-queue-continuation';

type Queue = { readonly tracks: readonly Track[]; readonly playbackTracks: readonly Track[] };

const TRACKS = makeQueue(['a', 'b']);
const LAST_TRACK = TRACKS[1] ?? null;

function renderContinuation(queue: Queue, currentTrackRef = { current: LAST_TRACK }) {
  return renderHook(
    ({ queues }: { queues: ReadonlyMap<string, Queue> }) =>
      useQueueContinuation({
        queues,
        currentTrackRef,
        // Never re-renders, so the hook's own view is all a same-tick caller sees.
        updatePlaybackTracks: () => {},
      }),
    { initialProps: { queues: new Map([['source', queue]]) } },
  );
}

function trackIds(tracks: readonly Track[]): readonly string[] {
  return tracks.map((track) => track.id);
}

describe('useQueueContinuation', () => {
  it('shows a committed new round before the queue state re-renders', () => {
    // Given the last track of a source playing
    const { result } = renderContinuation({ tracks: TRACKS, playbackTracks: TRACKS });

    // When the new round is committed
    result.current.continuedQueue('source');

    // Then the playback order already includes it
    expect(trackIds(result.current.playbackTracksOf('source'))).toEqual(['b', 'a']);
  });

  it('drops a committed round once the source is re-registered with the same tracks', () => {
    // Given a new round committed for a source
    const { result, rerender } = renderContinuation({ tracks: TRACKS, playbackTracks: TRACKS });
    result.current.continuedQueue('source');

    // When the source re-registers a fresh queue reusing the same track list
    rerender({ queues: new Map([['source', { tracks: TRACKS, playbackTracks: TRACKS }]]) });

    // Then the re-registered order is used
    expect(trackIds(result.current.playbackTracksOf('source'))).toEqual(['a', 'b']);
  });

  it('pads the tracks after a track with following rounds up to the requested count', () => {
    // Given the last of two tracks playing
    const { result } = renderContinuation({ tracks: TRACKS, playbackTracks: TRACKS });

    // When four upcoming tracks are drawn after it
    const upcoming = result.current.drawUpcoming('source', 'b', 4);

    // Then the following rounds fill them
    expect(trackIds(upcoming)).toEqual(['a', 'b', 'a', 'b']);
  });

  it('commits the same round that padded the upcoming tracks', () => {
    // Given a shuffle that orders each draw differently, and the first of three tracks playing
    let draws = 0;
    const shuffleSpy = spyOn(shuffleModule, 'shuffle').mockImplementation(
      <T>(items: readonly T[]): readonly T[] => {
        draws += 1;
        return draws % 2 === 0 ? [...items].reverse() : [...items];
      },
    );
    const tracks = makeQueue(['a', 'b', 'c']);
    const currentTrackRef = { current: tracks[0] ?? null };
    const { result } = renderContinuation({ tracks, playbackTracks: tracks }, currentTrackRef);
    const upcoming = result.current.drawUpcoming('source', 'a', 4);

    // When playback reaches the last track and the new round is committed
    currentTrackRef.current = tracks[2] ?? null;
    const committed = result.current.continuedQueue('source');

    // Then the committed round plays the padded order
    expect(trackIds(committed.slice(1))).toEqual(trackIds(upcoming.slice(2)));
    shuffleSpy.mockRestore();
  });

  it('draws no upcoming tracks after a track outside the queue', () => {
    // Given a source playing
    const { result } = renderContinuation({ tracks: TRACKS, playbackTracks: TRACKS });

    // When upcoming tracks are drawn after a track it does not hold
    const upcoming = result.current.drawUpcoming('source', 'gone', 4);

    // Then there are none
    expect(upcoming).toHaveLength(0);
  });
});
