import { describe, expect, it } from 'bun:test';
import { act, renderHook } from '@testing-library/react';

import type { Track } from '@/shared/types/track';

import { usePlayer } from './use-player';

function makeTrack(id: string): Track {
  return { id, uri: `file:///${id}.mp3`, title: id, durationMs: 1000 };
}

describe('usePlayer', () => {
  it('exposes progress state for the current track', () => {
    // Given a track available to the player
    const track = makeTrack('track');

    // When the player hook renders
    const { result } = renderHook(() => usePlayer([track], 'local'));
    act(() => result.current.toggleTrack(track));

    // Then the progress bar receives a zero position and the track duration
    expect(result.current.currentTime).toBe(0);
    expect(result.current.duration).toBe(1);
  });

  it('clears the current track when the music source changes', () => {
    // Given a track playing from the local source
    const track = makeTrack('local-track');
    const { result, rerender } = renderHook(
      ({ source }: { source: string | null }) => usePlayer([track], source),
      { initialProps: { source: 'local' } },
    );
    act(() => result.current.toggleTrack(track));

    // When the active source changes
    rerender({ source: 'jellyfin' });

    // Then the old source's track is no longer loaded
    expect(result.current.currentTrack).toBeNull();
  });
});
