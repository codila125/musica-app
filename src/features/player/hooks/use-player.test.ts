import { describe, expect, it } from 'bun:test';
import { act, renderHook } from '@testing-library/react';

import type { Track } from '@/shared/types/track';

import { usePlayer } from './use-player';

function makeTrack(id: string): Track {
  return { id, uri: `file:///${id}.mp3`, title: id, durationMs: 1000 };
}

describe('usePlayer', () => {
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
