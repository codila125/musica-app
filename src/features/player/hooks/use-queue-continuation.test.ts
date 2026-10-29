import { describe, expect, it } from 'bun:test';
import { renderHook } from '@testing-library/react';

import type { Track } from '@/shared/types/track';
import { makeQueue } from '../test-helpers';
import { useQueueContinuation } from './use-queue-continuation';

type Queue = { readonly tracks: readonly Track[]; readonly playbackTracks: readonly Track[] };

const TRACKS = makeQueue(['a', 'b']);
const LAST_TRACK = TRACKS[1] ?? null;

function renderContinuation(queue: Queue) {
  return renderHook(
    ({ queues }: { queues: ReadonlyMap<string, Queue> }) =>
      useQueueContinuation({
        queues,
        currentTrackRef: { current: LAST_TRACK },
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
});
